import Foundation

@main
struct CheckAiJournal {
    static func main() throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent("smartl3arn-journal-test-" + UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: root) }
        let journal = NativeAiJournal(directory: root)
        var checks = 0
        func expect(_ condition: Bool, _ message: String) {
            precondition(condition, message)
            checks += 1
        }
        let input: [String: Any] = ["deckName": "Test", "question": "Question", "referenceAnswer": "Reference", "userAnswer": "Answer", "language": "de", "max_tokens": 999999, "model": "untrusted/model"]
        let request = NativeAiEvaluationRequest.body(input: input, model: "trusted/model")!
        expect(request["max_tokens"] as? Int == 4096, "native token limit cannot be overridden")
        expect(request["model"] as? String == "trusted/model", "native model cannot be overridden")
        expect((request["messages"] as? [[String: String]])?.first?["content"]?.contains("German") == true, "native language selection")
        let instructions = (request["messages"] as! [[String: String]])[0]["content"]!
        expect(instructions.contains("equivalent mathematical notation, number words"), "native evaluator accepts alternate writing")
        expect(instructions.contains("Do not excuse a different numeric value, sign"), "native evaluator preserves mathematical correctness")
        expect(instructions.contains("complete sentences"), "native feedback requests complete sentences")
        let answerSchema = ((request["response_format"] as! [String: Any])["json_schema"] as! [String: Any])["schema"] as! [String: Any]
        let answerProperties = answerSchema["properties"] as! [String: Any]
        expect((answerProperties["feedback"] as! [String: Any])["maxLength"] == nil, "feedback is not limited to 240 characters")
        expect(NativeAiEvaluationRequest.body(input: ["body": request], model: "trusted/model") == nil, "arbitrary API body rejected")
        var oversized = input
        oversized["question"] = String(repeating: "x", count: 4001)
        expect(NativeAiEvaluationRequest.body(input: oversized, model: "trusted/model") == nil, "native field limit")
        oversized["question"] = String(repeating: "😀", count: 2001)
        expect(NativeAiEvaluationRequest.body(input: oversized, model: "trusted/model") == nil, "native UTF16 field limit matches JS")
        func record(_ body: [String: Any]?, reason: String? = nil, operation: String = "evaluate") {
            journal.record(body: body, model: "test/model", reason: reason, status: 200,
                durationMs: 50, operation: operation, credentialSource: "bundled")
        }
        let valid: [String: Any] = ["choices": [["message": ["content": "{\"verdict\":\"correct\",\"feedback\":\"Richtig\"}"]]]]
        expect(NativeAiJournal.evaluationIsValid(valid), "valid evaluation")
        expect(!NativeAiJournal.evaluationIsValid(["choices": []]), "missing evaluation rejected")
        var rubricInput = input
        rubricInput["evaluationScope"] = "criteria"
        rubricInput["criteria"] = [["id": "base", "description": "Identify the base"]]
        let source = "    return value\n"
        rubricInput["userAnswer"] = source
        rubricInput["referenceAnswer"] = source
        rubricInput["answerFormat"] = "code"
        rubricInput["codeLanguage"] = "Python"
        let rubricRequest = NativeAiEvaluationRequest.body(input: rubricInput, model: "trusted/model")!
        let rubricMessages = rubricRequest["messages"] as! [[String: String]]
        let context = try JSONSerialization.jsonObject(with: Data(rubricMessages[1]["content"]!.utf8)) as! [String: Any]
        expect(context["answer_format"] as? String == "code", "native code format forwarded")
        expect(context["code_language"] as? String == "Python", "native code language forwarded")
        expect(rubricMessages[0]["content"]!.contains("never claim runtime tests passed"), "native evaluator does not claim execution")
        expect(context["learner_answer"] as? String == source, "rubric preserves learner code whitespace")
        expect(context["reference_answer"] as? String == source, "rubric preserves reference code whitespace")
        rubricInput["criteria"] = [["id": "base", "description": "One"], ["id": "base", "description": "Two"]]
        expect(NativeAiEvaluationRequest.body(input: rubricInput, model: "trusted/model") == nil, "duplicate criterion rejected")
        let evidence = ["criteria": [["id": "base", "status": "missing", "reason": "The starting value is missing."]]]
        let evidenceJSON = String(data: try JSONSerialization.data(withJSONObject: evidence), encoding: .utf8)!
        let rubricResponse = ["choices": [["message": ["content": evidenceJSON]]]]
        expect(NativeAiJournal.evaluationIsValid(rubricResponse, criteria: ["base"]), "criterion evidence accepted")
        expect(!NativeAiJournal.evaluationIsValid(rubricResponse, criteria: ["other"]), "foreign criterion rejected")
        expect(!NativeAiJournal.evaluationIsValid(valid, criteria: ["base"]), "legacy verdict cannot release a learning chapter")
        var workingInput = input
        workingInput["evaluationScope"] = "answer_and_working"
        workingInput["referenceWorking"] = ""
        workingInput["userWorking"] = "2 + 2 = 4"
        let workingRequest = NativeAiEvaluationRequest.body(input: workingInput, model: "trusted/model")!
        let schema = ((workingRequest["response_format"] as! [String: Any])["json_schema"] as! [String: Any])["schema"] as! [String: Any]
        expect((schema["required"] as! [String]).contains("working"), "separate working feedback is required")
        expect(!NativeAiJournal.evaluationIsValid(valid, requiresWorking: true), "missing working output rejected")
        let combined: [String: Any] = ["choices": [["message": ["content": "{\"verdict\":\"correct\",\"feedback\":\"Result\",\"working\":{\"verdict\":\"incorrect\",\"feedback\":\"Step\"}}"]]]]
        expect(NativeAiJournal.evaluationIsValid(combined, requiresWorking: true), "independent working output accepted")
        workingInput["userWorking"] = String(repeating: "x", count: 4001)
        expect(NativeAiEvaluationRequest.body(input: workingInput, model: "trusted/model") == nil, "working input is bounded natively")
        expect(!NativeAiJournal.evaluationIsValid(["choices": [["message": ["content": "{\"verdict\":\"correct\",\"feedback\":\" \"}"]]]]), "empty feedback rejected")
        record(["model": "test/model", "apiKey": "SECRET", "choices": "PRIVATE ANSWER",
            "usage": ["prompt_tokens": 100, "completion_tokens": 20, "cost": 0.002,
                "prompt_tokens_details": ["cached_tokens": 50], "completion_tokens_details": ["reasoning_tokens": 10]]])
        record(["usage": ["cost": 0.001]], reason: "invalid-response")
        record(nil, reason: "timeout")
        record(["usage": ["prompt_tokens": 0, "completion_tokens": 0, "cost": 0]])
        record(["usage": ["cost": "0", "prompt_tokens": true, "completion_tokens": -1]])
        record(nil, operation: "validate-key")
        let report = NativeAiJournal(directory: root).report(model: "configured/model")
        let groups = report["groups"] as! [[String: Any]]
        let group = groups[0]
        expect(report["model"] as? String == "configured/model", "configured model")
        expect(groups.count == 1, "groups per actual model and local day")
        expect(group["requests"] as? Int == 5, "validation excluded; requests persist after restart")
        expect(group["successes"] as? Int == 3 && group["failures"] as? Int == 2, "failed checks counted")
        expect(group["totalTokens"] as? Int == 120, "tokens do not double-count cache or reasoning")
        expect(group["cachedTokens"] as? Int == 50 && group["reasoningTokens"] as? Int == 10, "subsets recorded")
        expect(group["tokenRequests"] as? Int == 2, "unknown invalid and boolean counts excluded")
        expect(group["costRequests"] as? Int == 3, "free known; unknown excluded")
        expect(abs((group["costUsd"] as! Double) - 0.003) < 0.0000001, "cost of malformed output retained")
        let raw = try String(contentsOf: root.appendingPathComponent("api-usage.jsonl"), encoding: .utf8)
        let logs = journal.diagnostics()["content"] as! String
        expect(!raw.contains("SECRET") && !raw.contains("PRIVATE ANSWER"), "usage privacy")
        expect(!logs.contains("SECRET") && !logs.contains("PRIVATE ANSWER"), "diagnostics privacy")
        expect(logs.contains("timeout") && logs.contains("invalid-response"), "failure diagnostics")
        let logUrl = root.appendingPathComponent("openrouter-debug.jsonl")
        try "{\"timestamp\":\"2026-10-04T10:00:00Z\",\"model\":\"sk-or-v1-secret\",\"reason\":\"secret-key\",\"apiKey\":\"secret-key\"}\n".write(to: logUrl, atomically: true, encoding: .utf8)
        expect(!(journal.diagnostics()["content"] as! String).contains("secret"), "export sanitizes historical values")
        try String(repeating: " ", count: 1_048_576).write(to: logUrl, atomically: true, encoding: .utf8)
        record(nil, reason: "timeout", operation: "validate-key")
        expect(FileManager.default.fileExists(atPath: logUrl.path + ".1"), "diagnostic logs rotate")
        try (raw + "interrupted-row\n").write(to: root.appendingPathComponent("api-usage.jsonl"), atomically: true, encoding: .utf8)
        expect(journal.report(model: "test/model")["unreadableEntries"] as? Int == 1, "corrupt rows reported")
        let blocked = root.appendingPathComponent("not-a-directory")
        try Data().write(to: blocked)
        let broken = NativeAiJournal(directory: blocked)
        broken.record(body: nil, model: "test/model", reason: "timeout", status: nil, durationMs: 1, operation: "evaluate", credentialSource: nil)
        expect(broken.report(model: "test/model")["persistenceError"] as? Bool == true, "storage failure visible")
        print("Native iOS AI journal: \(checks) checks passed.")
    }
}
