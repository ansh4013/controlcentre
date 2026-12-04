CONTROL ROOM ANALYTICS UPDATE

Files:
- advanced.html : updated website management workspace, showing views plus CountAPI tracker metrics (sessions, engaged visits, new/returning audience, mobile/desktop, source counters, chatbot messages/errors)
- tracker2.js   : your supplied Analysis Tracker v3 script

Setup:
1. Upload advanced.html to your control repository (or rename it to the page filename you use).
2. Keep tracker2.js published at https://ansh4013.github.io/control/tracker2.js
3. On each tracked website include:
   <script src="https://ansh4013.github.io/control/tracker2.js" data-site="your-site-id" data-counter-key="your_counter_key_views"></script>
4. Add that website in the workspace using the same counter key.

Important:
- The tracker counts aggregate events via CountAPI; it does not provide identifiable visitor profiles.
- LocalStorage website registry is stored only in the browser that manages the workspace.
- Metric cards display N/A until that tracker key has recorded data / the metric key is available.
- Existing site defaults retain their original counter keys.
