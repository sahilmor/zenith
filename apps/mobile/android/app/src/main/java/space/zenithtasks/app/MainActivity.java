package space.zenithtasks.app;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        // Back goes to the last page. On the first page, and on the "can't be reached" page, where
        // the last page would only fail again, it leaves the app and keeps it open behind.
        WebView page = getBridge().getWebView();
        OnBackPressedCallback back = new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                String url = page.getUrl();
                boolean unreachable = url != null && url.startsWith(getBridge().getLocalUrl());
                if (page.canGoBack() && !unreachable) page.goBack();
                else moveTaskToBack(true);
            }
        };
        getOnBackPressedDispatcher().addCallback(this, back);
    }
}
