package com.smartl3arn.app;

import com.getcapacitor.BridgeActivity;
import android.os.Bundle;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle state) {
        registerPlugin(NativeAiPlugin.class);
        super.onCreate(state);
    }
}
