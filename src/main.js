// Local self-hosted fonts & Material Symbols icons (no external CDNs)
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import 'material-symbols/outlined.css';

// Locally compiled Tailwind CSS + Equalify styles (loaded after icon font so utility sizes win)
import './style.css';

// Preserved Equalify application logic
import './app.js';

// Phase 3 screens & complete workflows
import './phase3.js';

// Phase 5 Supabase OAuth, migration & cloud sync
import './phase5-ui.js';

// Capacitor native Android integration (StatusBar, Keyboard, hardware Back button)
import './capacitor-bridge.js';
