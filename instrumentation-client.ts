import posthog from "posthog-js";

// The room id is the only key to a shared board, so it must never reach analytics.
const removeRoomId = (text: string) => text.replace(/(room(?:Id)?=|\/rooms\/)[\w-]+/gi, '$1removed');

const posthogKey = process.env.NEXT_PUBLIC_POSTHOG_KEY;

if (posthogKey) {
  posthog.init(posthogKey, {
    api_host: "/ingest",
    ui_host: "https://us.posthog.com",
    defaults: "2026-01-30",

    // Feature flag requests skip before_send, so the built-in masking covers those.
    mask_personal_data_properties: true,
    custom_personal_data_properties: ["room"],
    before_send: (event) => {
      if (!event) return event;
      const { properties, $set, $set_once } = event;
      return { ...event, ...JSON.parse(removeRoomId(JSON.stringify({ properties, $set, $set_once }))) };
    },
    mask_all_text: true,
    mask_all_element_attributes: true,

    // Error tracking
    capture_exceptions: true,
    
    // Performance monitoring
    capture_performance: {
      web_vitals: true,
      network_timing: true,
    },
    
    // Session recording - mask all sensitive content
    session_recording: {
      maskAllInputs: true,
      maskTextSelector: '*',
      recordHeaders: false,
      recordBody: false,
      maskCapturedNetworkRequestFn: (request) => ({ ...request, name: request.name && removeRoomId(request.name) }),
    },
    
    // Capture console logs for debugging (dev only)
    enable_recording_console_log: process.env.NODE_ENV === "development",
    
    // Debug mode in development
    debug: process.env.NODE_ENV === "development",
  });
}
