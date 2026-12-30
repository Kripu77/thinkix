import posthog from "posthog-js";

const removeSecrets = (text: string) =>
  text.replace(/(room(?:Id)?=|\/rooms\/)[\w-]+/gi, '$1removed').replace(/(\/(?:sign-in|consent))\?[^"\\\s]*/g, '$1');

const posthogKey = process.env.NEXT_PUBLIC_POSTHOG_KEY;

if (posthogKey) {
  posthog.init(posthogKey, {
    api_host: "/ingest",
    ui_host: "https://us.posthog.com",
    defaults: "2026-01-30",

    mask_personal_data_properties: true,
    custom_personal_data_properties: ["room"],
    before_send: (event) => {
      if (!event) return event;
      const { properties, $set, $set_once } = event;
      return { ...event, ...JSON.parse(removeSecrets(JSON.stringify({ properties, $set, $set_once }))) };
    },
    mask_all_text: true,
    mask_all_element_attributes: true,

    capture_exceptions: true,
    
    capture_performance: {
      web_vitals: true,
      network_timing: true,
    },
    
    disable_session_recording: true,

    debug: process.env.NODE_ENV === "development",
  });
}
