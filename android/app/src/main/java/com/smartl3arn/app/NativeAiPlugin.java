package com.smartl3arn.app;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name = "NativeAi")
public class NativeAiPlugin extends Plugin {
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final ScheduledExecutorService deadlines = Executors.newSingleThreadScheduledExecutor();
    private JSONObject config = new JSONObject();
    private final Object lock = new Object();
    private volatile boolean persistenceError;
    private final java.util.Set<PluginCall> pending = java.util.concurrent.ConcurrentHashMap.newKeySet();
    private JSONObject templates = new JSONObject();
    private static final String ALIAS = "smartL3arn.openrouter";
    @Override public void load() {
        try (InputStream input = getContext().getAssets().open("ai-request-templates.json")) { templates = new JSONObject(read(input, 128000)); }
        catch (Exception ignored) { /* Evaluations fail closed if templates are absent. */ }
        try (InputStream input = getContext().getAssets().open("openrouter-private-build.json")) {
            config = new JSONObject(read(input, 64000));
        } catch (Exception ignored) { /* A build without credentials is supported. */ }
    }
    private String model() { return config.optString("OPENROUTER_MODEL", "openrouter/free"); }
    private AtomicFile credentialFile() { return new AtomicFile(new File(getContext().getNoBackupFilesDir(), "openrouter.enc")); }
    private SecretKey encryptionKey() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore"); store.load(null);
        if (store.containsAlias(ALIAS)) return (SecretKey) store.getKey(ALIAS, null);
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return generator.generateKey();
    }
    private void writeCredential(String source, String key) throws Exception {
        synchronized (lock) {
            JSONObject record = new JSONObject().put("source", source).put("key", key);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.ENCRYPT_MODE, encryptionKey());
            JSONObject sealed = new JSONObject().put("iv", Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP))
                .put("data", Base64.encodeToString(cipher.doFinal(record.toString().getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP));
            AtomicFile file = credentialFile(); FileOutputStream output = null;
            try { output = file.startWrite(); output.write(sealed.toString().getBytes(StandardCharsets.UTF_8)); file.finishWrite(output); }
            catch (Exception error) { if (output != null) file.failWrite(output); throw error; }
        }
    }
    private JSONObject credential() throws Exception {
        synchronized (lock) {
            JSONObject record = null;
            try (InputStream input = credentialFile().openRead()) {
                JSONObject sealed = new JSONObject(read(input, 32000));
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.DECRYPT_MODE, encryptionKey(), new GCMParameterSpec(128, Base64.decode(sealed.getString("iv"), Base64.NO_WRAP)));
                record = new JSONObject(new String(cipher.doFinal(Base64.decode(sealed.getString("data"), Base64.NO_WRAP)), StandardCharsets.UTF_8));
            } catch (FileNotFoundException ignored) { /* First installation. */ }
            if (record == null || "build".equals(record.optString("source"))) {
                String key = config.optString("OPENROUTER_API_KEY", "").trim();
                if (record == null || !key.equals(record.optString("key"))) writeCredential("build", key);
                record = new JSONObject().put("source", "build").put("key", key);
            }
            return record;
        }
    }
    private JSObject result(boolean ok, String reason) { JSObject r = new JSObject(); r.put("ok", ok); if (reason != null) r.put("reason", reason); return r; }
    private void resolve(PluginCall call, JSObject value) { if (pending.remove(call)) call.resolve(value); }
    private interface Action { void run() throws Exception; }
    private void execute(PluginCall call, Action action) {
        pending.add(call);
        try { executor.execute(() -> { try { action.run(); } catch (Exception ignored) { if (pending.contains(call)) resolve(call,result(false, "secure-storage-unavailable")); } finally { pending.remove(call); } }); }
        catch (java.util.concurrent.RejectedExecutionException ignored) { resolve(call,result(false, "unavailable")); }
    }
    @PluginMethod public void getAiStatus(PluginCall call) { execute(call, () -> {
        JSONObject record = credential(); boolean configured = !record.optString("key").isEmpty() && !"disabled".equals(record.optString("source"));
        JSObject r = new JSObject(); r.put("available", true); r.put("configured", configured); r.put("model", model());
        r.put("credentialSource", configured ? "user".equals(record.optString("source")) ? "stored" : "bundled" : JSONObject.NULL); resolve(call,r);
    }); }
    @PluginMethod public void removeOpenRouterKey(PluginCall call) { execute(call, () -> { writeCredential("disabled", ""); resolve(call,result(true, null)); }); }
    @PluginMethod public void restoreBuildKey(PluginCall call) { execute(call, () -> { writeCredential("build", config.optString("OPENROUTER_API_KEY", "")); resolve(call,result(true, null)); }); }
    @PluginMethod public void saveOpenRouterKey(PluginCall call) { execute(call, () -> {
        String key = call.getString("apiKey", "").trim();
        if (key.isEmpty() || key.length() > 4000) { resolve(call,result(false, "invalid-input")); return; }
        JSObject response = request("key", key, null);
        if (response.optBoolean("ok")) {
            try { credential(); } catch (Exception error) {
                if (!(error instanceof javax.crypto.AEADBadTagException || error instanceof android.security.keystore.KeyPermanentlyInvalidatedException || error instanceof java.security.UnrecoverableKeyException || error instanceof org.json.JSONException || error instanceof IllegalArgumentException)) throw error;
                synchronized(lock) { KeyStore store=KeyStore.getInstance("AndroidKeyStore"); store.load(null); store.deleteEntry(ALIAS); credentialFile().delete(); }
            }
            writeCredential("user", key);
        }
        resolve(call,response);
    }); }
    @PluginMethod public void testOpenRouterConnection(PluginCall call) { execute(call, () -> {
        JSONObject record = credential(); String key = record.optString("key");
        resolve(call,key.isEmpty() ? result(false, "not-configured") : request("key", key, null));
    }); }
    @PluginMethod public void evaluateCriteria(PluginCall call) { evaluate(call); }
    @PluginMethod public void evaluateAnswer(PluginCall call) { evaluate(call); }
    private void evaluate(PluginCall call) { execute(call, () -> {
        String key = credential().optString("key");
        if (key.isEmpty()) { resolve(call,result(false, "not-configured")); return; }
        JSONObject supplied;
        try { supplied = evaluationRequest(call); } catch (Exception ignored) { resolve(call,result(false, "invalid-input")); return; }
        resolve(call,request("chat/completions", key, supplied));
    }); }
    private String field(PluginCall call, String name, boolean empty, boolean preserve) throws Exception {
        Object raw = call.getData().opt(name);
        if (!(raw instanceof String)) throw new IllegalArgumentException();
        String value = (String)raw;
        if (!empty && value.trim().isEmpty() || (preserve ? value : value.trim()).length() > 4000) throw new IllegalArgumentException();
        return preserve ? value : value.trim();
    }
    private JSONObject evaluationRequest(PluginCall call) throws Exception {
        if (call.getData().has("request")) throw new IllegalArgumentException();
        String scope = "evaluateCriteria".equals(call.getMethodName()) ? "criteria" : call.getString("evaluationScope", "answer");
        if (!java.util.Arrays.asList("answer", "working", "answer_and_working", "criteria").contains(scope)) throw new IllegalArgumentException();
        String language = call.getString("language", "auto");
        if (!java.util.Arrays.asList("de", "en").contains(language)) language = "auto";
        JSONObject body = new JSONObject(templates.getJSONObject(language + ":" + scope).toString());
        body.put("model", model());
        JSONObject context = new JSONObject().put("deck", field(call,"deckName",true,false)).put("question",field(call,"question",false,false))
            .put("reference_answer",field(call,"referenceAnswer",false,scope.equals("criteria"))).put("learner_answer",field(call,"userAnswer",false,scope.equals("criteria")));
        if (scope.equals("working") || scope.equals("answer_and_working")) context.put("reference_working",field(call,"referenceWorking",true,false)).put("learner_working",field(call,"userWorking",false,false));
        if (scope.equals("criteria")) {
            JSONArray criteria = call.getArray("criteria"), ids = new JSONArray(), clean = new JSONArray();
            if (criteria == null || criteria.length() < 1 || criteria.length() > 8) throw new IllegalArgumentException();
            java.util.HashSet<String> seen = new java.util.HashSet<>();
            for (int i=0; i<criteria.length(); i++) {
                JSONObject item=criteria.getJSONObject(i);
                Object id=item.opt("id"), description=item.opt("description");
                if (!(id instanceof String) || !((String)id).matches("[A-Za-z0-9_-]{1,80}") || !seen.add((String)id)
                    || !(description instanceof String) || ((String)description).trim().isEmpty() || ((String)description).length()>480) throw new IllegalArgumentException();
                ids.put(id); clean.put(new JSONObject().put("id",id).put("description",description));
            }
            context.put("criteria",clean);
            if (call.getData().has("answerFormat")) {
                String format=call.getString("answerFormat");
                if (!java.util.Arrays.asList("text","code","formula").contains(format)) throw new IllegalArgumentException();
                context.put("answer_format",format);
            }
            if (call.getData().has("codeLanguage")) { String value=field(call,"codeLanguage",false,false); if(value.length()>80) throw new IllegalArgumentException(); context.put("code_language",value); }
            body.getJSONObject("response_format").getJSONObject("json_schema").getJSONObject("schema").getJSONObject("properties").getJSONObject("criteria").getJSONObject("items").getJSONObject("properties").getJSONObject("id").put("enum",ids);
        }
        body.getJSONArray("messages").getJSONObject(1).put("content",context.toString());
        return body;
    }
    private JSObject request(String endpoint, String key, JSONObject body) {
        if (body != null) {
            android.content.SharedPreferences prefs=getContext().getSharedPreferences("ai-limits",0);
            String day=new java.text.SimpleDateFormat("yyyy-MM-dd",java.util.Locale.ROOT).format(new java.util.Date());
            try {
                long now=System.currentTimeMillis(); JSONArray recent=new JSONArray(prefs.getString("recent","[]")), next=new JSONArray();
                for(int i=0;i<recent.length();i++) if(recent.getLong(i)>now-60000) next.put(recent.getLong(i));
                int count=day.equals(prefs.getString("day",""))?prefs.getInt("count",0):0;
                if(next.length()>=10 || count>=100) return result(false,"rate-limit");
                next.put(now);
                if(!prefs.edit().putString("day",day).putInt("count",count+1).putString("recent",next.toString()).commit()) return result(false,"unavailable");
            } catch(Exception ignored) { return result(false,"unavailable"); }
        }
        long started = System.currentTimeMillis(); int status = 0; String reason = null; JSONObject json = null;
        HttpURLConnection connection = null;
        AtomicBoolean timedOut = new AtomicBoolean(false); ScheduledFuture<?> deadline = null;
        try {
            connection = (HttpURLConnection) new URL("https://openrouter.ai/api/v1/" + endpoint).openConnection();
            final HttpURLConnection active = connection;
            deadline = deadlines.schedule(() -> { timedOut.set(true); active.disconnect(); }, 60, TimeUnit.SECONDS);
            connection.setInstanceFollowRedirects(false); connection.setConnectTimeout(15000); connection.setReadTimeout(45000);
            connection.setRequestProperty("Authorization", "Bearer " + key); connection.setRequestProperty("X-Title", "smartL3arn");
            if (body != null) { connection.setRequestMethod("POST"); connection.setDoOutput(true); connection.setRequestProperty("Content-Type", "application/json");
                try (OutputStream out = connection.getOutputStream()) { out.write(body.toString().getBytes(StandardCharsets.UTF_8)); } }
            status = connection.getResponseCode();
            if (status >= 200 && status < 300) {
                json = new JSONObject(read(connection.getInputStream(), 1048576));
                if (json.has("error") || body != null && !validEvaluation(json, body)) reason = "invalid-response";
                if (body == null && json.optJSONObject("data") == null) reason = "invalid-response";
            } else reason = status == 401 ? "auth" : status == 402 ? "credits" : status == 403 ? "forbidden" : status == 429 ? "rate-limit" : "unavailable";
        } catch (java.net.SocketTimeoutException ignored) { reason = "timeout"; }
        catch (Exception ignored) { reason = "unavailable"; }
        finally { if (deadline != null) deadline.cancel(false); if (connection != null) connection.disconnect(); }
        if (timedOut.get()) reason = "timeout";
        journal(endpoint, reason, status, System.currentTimeMillis() - started, body == null ? null : json);
        JSObject r = result(reason == null, reason); if (reason == null && body != null) r.put("body", json); return r;
    }
    private boolean validEvaluation(JSONObject response, JSONObject request) {
        try {
            JSONObject choice = response.getJSONArray("choices").getJSONObject(0);
            if (choice.has("error") || "error".equals(choice.optString("finish_reason"))) return false;
            JSONObject parsed = new JSONObject(choice.getJSONObject("message").getString("content"));
            JSONObject schema = request.getJSONObject("response_format").getJSONObject("json_schema").getJSONObject("schema");
            if (!validSchema(parsed, schema)) return false;
            if (parsed.has("criteria")) {
                JSONArray expected = schema.getJSONObject("properties").getJSONObject("criteria").getJSONObject("items").getJSONObject("properties").getJSONObject("id").getJSONArray("enum");
                JSONArray criteria = parsed.getJSONArray("criteria"); java.util.HashSet<String> seen = new java.util.HashSet<>();
                if (criteria.length() != expected.length()) return false;
                for (int i = 0; i < criteria.length(); i++) if (!seen.add(criteria.getJSONObject(i).getString("id"))) return false;
            }
            return true;
        } catch (Exception ignored) { return false; }
    }
    private boolean validSchema(Object value, JSONObject schema) throws Exception {
        if (schema.has("enum")) { JSONArray values = schema.getJSONArray("enum"); boolean found = false; for (int i = 0; i < values.length(); i++) if (values.get(i).equals(value)) found = true; if (!found) return false; }
        switch (schema.optString("type")) {
            case "string": return value instanceof String && !((String)value).trim().isEmpty() && ((String)value).length() <= schema.optInt("maxLength",4000);
            case "array":
                if (!(value instanceof JSONArray) || ((JSONArray)value).length() > 8) return false;
                for (int i = 0; i < ((JSONArray)value).length(); i++) if (!validSchema(((JSONArray)value).get(i), schema.getJSONObject("items"))) return false;
                return true;
            case "object":
                if (!(value instanceof JSONObject)) return false;
                JSONObject object = (JSONObject)value, properties = schema.getJSONObject("properties"); JSONArray required = schema.getJSONArray("required");
                for (int i = 0; i < required.length(); i++) if (!object.has(required.getString(i))) return false;
                java.util.Iterator<String> names = object.keys();
                while (names.hasNext()) { String name = names.next(); if (!properties.has(name) || !validSchema(object.get(name),properties.getJSONObject(name))) return false; }
                return true;
            default: return false;
        }
    }
    private static String read(InputStream input, int maximum) throws IOException {
        try (InputStream in = input; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192]; int count;
            while ((count = in.read(buffer)) >= 0) { if (out.size() + count > maximum) throw new IOException("Size limit"); out.write(buffer, 0, count); }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }
    private File journalFile() { return new File(getContext().getNoBackupFilesDir(), "ai-metadata.json"); }
    private JSONObject readJournal() throws Exception { try (InputStream in = new FileInputStream(journalFile())) { return new JSONObject(read(in, 4 * 1024 * 1024)); } catch (FileNotFoundException ignored) { return new JSONObject().put("groups", new JSONArray()).put("diagnostics", new JSONArray()); } }
    private void journal(String endpoint, String reason, int status, long duration, JSONObject body) {
        try {
            JSONObject journal = readJournal(); JSONArray diagnostics = journal.getJSONArray("diagnostics");
            diagnostics.put(new JSONObject().put("at", System.currentTimeMillis()).put("operation", endpoint.equals("key") ? "validate-key" : "evaluate")
                .put("status", status).put("durationMs", duration).put("reason", reason == null ? "success" : reason));
            while (diagnostics.length() > 200) diagnostics.remove(0);
            if (!endpoint.equals("key")) {
                String day = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.ROOT).format(new java.util.Date());
                String actualModel = body == null ? model() : body.optString("model", model());
                JSONArray groups = journal.getJSONArray("groups"); JSONObject group = null;
                for (int i = 0; i < groups.length(); i++) if (day.equals(groups.getJSONObject(i).getString("day")) && actualModel.equals(groups.getJSONObject(i).getString("model"))) group = groups.getJSONObject(i);
                if (group == null) { group = new JSONObject().put("day", day).put("model", actualModel);
                    for (String field : new String[]{"requests","successes","failures","inputTokens","outputTokens","totalTokens","cachedTokens","reasoningTokens","tokenRequests","costRequests","costUsd"}) group.put(field, 0); groups.put(group); }
                increment(group, "requests", 1); increment(group, reason == null ? "successes" : "failures", 1);
                JSONObject usage = body == null ? null : body.optJSONObject("usage");
                if (usage != null) {
                    long in = Math.max(0, usage.optLong("prompt_tokens", 0)), out = Math.max(0, usage.optLong("completion_tokens", 0));
                    increment(group,"inputTokens",in); increment(group,"outputTokens",out); increment(group,"totalTokens",Math.max(0,usage.optLong("total_tokens",in+out)));
                    if (usage.has("prompt_tokens") && usage.has("completion_tokens")) increment(group,"tokenRequests",1);
                    JSONObject prompt = usage.optJSONObject("prompt_tokens_details"), completion = usage.optJSONObject("completion_tokens_details");
                    if (prompt != null) increment(group,"cachedTokens",Math.max(0,prompt.optLong("cached_tokens",0)));
                    if (completion != null) increment(group,"reasoningTokens",Math.max(0,completion.optLong("reasoning_tokens",0)));
                    double cost = usage.optDouble("cost", -1); if (Double.isFinite(cost) && cost >= 0) { increment(group,"costRequests",1); group.put("costUsd",group.optDouble("costUsd")+cost); }
                }
            }
            AtomicFile file = new AtomicFile(journalFile()); FileOutputStream out = null;
            try { out = file.startWrite(); out.write(journal.toString().getBytes(StandardCharsets.UTF_8)); file.finishWrite(out); }
            catch (Exception error) { if (out != null) file.failWrite(out); throw error; }
            persistenceError = false;
        } catch (Exception ignored) { persistenceError = true; }
    }
    private void increment(JSONObject object, String field, long amount) throws Exception { object.put(field, object.optLong(field) + amount); }
    @PluginMethod public void getApiUsage(PluginCall call) { execute(call, () -> { JSObject r = new JSObject(); r.put("model",model()); r.put("groups",readJournal().getJSONArray("groups")); r.put("persistenceError",persistenceError); r.put("unreadableEntries",0); resolve(call,r); }); }
    @PluginMethod public void getAiDiagnostics(PluginCall call) { execute(call, () -> { JSObject r = new JSObject(); r.put("filename","openrouter-android.json"); r.put("content",readJournal().getJSONArray("diagnostics").toString()); r.put("persistenceError",persistenceError); resolve(call,r); }); }
    @Override protected void handleOnDestroy() { for (PluginCall call : pending) resolve(call,result(false,"unavailable")); pending.clear(); executor.shutdownNow(); deadlines.shutdownNow(); }
}
