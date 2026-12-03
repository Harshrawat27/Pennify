import PostHog from 'posthog-react-native';
import { currentLanguage } from '@/lib/i18n';

/**
 * Anonymous product analytics (PostHog, "Spendler" project).
 *
 * Privacy rules — keep them when adding events:
 * - Never send amounts, merchant names, notes, categories, account names,
 *   email, name or anything the user typed. Only "what happened", never "what".
 * - No identify(): users stay anonymous (random install ID only).
 * - No session replay, no touch autocapture.
 * - Users can switch it off in Settings ("Share anonymous usage data").
 *
 * Disclosed in the privacy policy and in the App Store privacy label
 * (Usage Data → Product Interaction, not linked to identity, not tracking).
 */
const POSTHOG_KEY = 'phc_sJqpcqA4e2hpWgis9B4N5xTxnHGpzZuYFfWXu6mXWZN6';

export const posthog = new PostHog(POSTHOG_KEY, {
  host: 'https://us.i.posthog.com',
  // Only real users count — nothing is sent from development builds.
  disabled: __DEV__,
  captureAppLifecycleEvents: true, // Application Installed / Opened / Backgrounded
  enableSessionReplay: false,
  personProfiles: 'identified_only',
});

let languageRegistered = false;
function ensureLanguage() {
  if (languageRegistered) return;
  languageRegistered = true;
  void posthog.register({ app_ui_language: currentLanguage() });
}

export type AnalyticsEvent =
  | 'welcome_viewed'
  | 'onboarding_started'
  | 'onboarding_step_viewed'
  | 'onboarding_completed'
  | 'sign_in_viewed'
  | 'paywall_viewed'
  | 'paywall_closed'
  | 'subscription_purchased';

type Props = Record<string, string | number | boolean | null>;

export function track(event: AnalyticsEvent, props?: Props) {
  try {
    ensureLanguage();
    posthog.capture(event, props);
  } catch {
    // Analytics must never break the app
  }
}

export function isAnalyticsEnabled() {
  return !posthog.optedOut;
}

export async function setAnalyticsEnabled(enabled: boolean) {
  if (enabled) await posthog.optIn();
  else await posthog.optOut();
}
