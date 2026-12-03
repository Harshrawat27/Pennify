import { api } from '@/convex/_generated/api';
import { deleteAccount } from '@/lib/account/deleteAccount';
import { authClient } from '@/lib/auth-client';
import { useAuthenticatedUserId } from '@/lib/hooks/useAuthenticatedUserId';
import {
  getOfferings,
  getStatusFromCustomerInfo,
  restorePurchases,
} from '@/lib/revenuecat';
import { Feather } from '@expo/vector-icons';
import { useMutation } from 'convex/react';
import { router, useNavigation } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import Purchases, {
  INTRO_ELIGIBILITY_STATUS,
  PACKAGE_TYPE,
  PurchasesPackage,
} from 'react-native-purchases';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appLocale, t } from '@/lib/i18n';
import { formatNumber, withSymbol } from '@/lib/utils/currency';
import { track } from '@/lib/analytics';
import { scheduleTrialEndingReminder } from '@/lib/utils/notifications';

// Master switch for the 3-day free trial. Set to `true` to bring the trial back
// (also re-add the Introductory Offer to the products in App Store Connect).
// When `false`, the paywall never shows or grants a trial regardless of Apple eligibility.
const TRIAL_ENABLED = true;

const getTimelineSteps = () => [
  {
    icon: 'unlock',
    color: '#F97316',
    title: t('paywall.stepTodayTitle'),
    description: t('paywall.stepTodayBody') as string | null,
  },
  {
    icon: 'bell',
    color: '#F97316',
    title: t('paywall.stepReminderTitle'),
    description: t('paywall.stepReminderBody') as string | null,
  },
  {
    icon: 'award',
    color: '#000',
    title: t('paywall.stepBillingTitle'),
    description: null as string | null,
  },
];

const getFeatures = () => [
  t('paywall.feature1'),
  t('paywall.feature2'),
  t('paywall.feature3'),
  t('paywall.feature4'),
];

export default function PaywallScreen() {
  const TIMELINE_STEPS = getTimelineSteps();
  const FEATURES = getFeatures();
  const insets = useSafeAreaInsets();
  const { data: session } = authClient.useSession();
  const navigation = useNavigation();
  const [isDeleting, setIsDeleting] = useState(false);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<'yearly' | 'monthly' | 'lifetime'>(
    'yearly'
  );
  const [monthlyPackage, setMonthlyPackage] = useState<PurchasesPackage | null>(
    null
  );
  const [yearlyPackage, setYearlyPackage] = useState<PurchasesPackage | null>(
    null
  );
  // One-time purchase (spendler_lifetime). Only shown once RevenueCat returns it.
  const [lifetimePackage, setLifetimePackage] = useState<PurchasesPackage | null>(
    null
  );
  const [trialEligible, setTrialEligible] = useState(TRIAL_ENABLED); // gated by master switch
  const updateSubscription = useMutation(api.preferences.updateSubscription);
  const userId = session?.user?.id;
  const authenticatedUserId = useAuthenticatedUserId();

  // Cross-fade animation
  const yearlyOpacity = useRef(new Animated.Value(1)).current;
  const monthlyOpacity = useRef(new Animated.Value(0)).current;
  const lifetimeOpacity = useRef(new Animated.Value(0)).current;
  // Title + feature list: yearly shows the trial timeline, monthly & lifetime the feature list
  const nonYearlyOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const to = (v: Animated.Value, on: boolean) =>
      Animated.timing(v, { toValue: on ? 1 : 0, duration: 180, useNativeDriver: true });
    Animated.parallel([
      to(yearlyOpacity, selectedPlan === 'yearly'),
      to(monthlyOpacity, selectedPlan === 'monthly'),
      to(lifetimeOpacity, selectedPlan === 'lifetime'),
      to(nonYearlyOpacity, selectedPlan !== 'yearly'),
    ]).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPlan]);

  // Analytics: opened from onboarding (replace → no back stack) or from inside the app
  const paywallSource = navigation.canGoBack() ? 'in_app' : 'onboarding';
  useEffect(() => {
    track('paywall_viewed', { source: paywallSource });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load RevenueCat offerings + check trial eligibility
  useEffect(() => {
    getOfferings().then(async (offering) => {
      if (!offering) return;
      let yPkg: PurchasesPackage | null = null;
      for (const pkg of offering.availablePackages) {
        const id = pkg.product.identifier;
        if (id.includes('monthly')) setMonthlyPackage(pkg);
        if (pkg.packageType === PACKAGE_TYPE.LIFETIME || id.includes('lifetime')) {
          setLifetimePackage(pkg);
          continue;
        }
        if (id.includes('yearly')) {
          setYearlyPackage(pkg);
          yPkg = pkg;
        }
      }
      if (TRIAL_ENABLED && yPkg) {
        try {
          const result =
            await Purchases.checkTrialOrIntroductoryPriceEligibility([
              yPkg.product.identifier,
            ]);
          const status = result[yPkg.product.identifier]?.status;
          setTrialEligible(
            status ===
              INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_ELIGIBLE
          );
        } catch {
          setTrialEligible(false);
        }
      }
    });
  }, []);

  // Derive display prices from RevenueCat (fallback to hardcoded)
  const monthlyPrice = monthlyPackage?.product.priceString ?? '$4.99';
  const yearlyPrice = yearlyPackage?.product.priceString ?? '$19.99';
  const lifetimePrice = lifetimePackage?.product.priceString ?? '$49.99';
  // Extract currency symbol from priceString (e.g. "$19.99" → "$", "₹1,999" → "₹")
  const currencySymbol = yearlyPackage
    ? yearlyPackage.product.priceString.replace(/[\d,.\s]/g, '').trim() || '$'
    : '$';
  // RevenueCat gives a localized per-month price (e.g. "1,67 €"); fall back to
  // our own calculation if it's missing.
  const yearlyPerMonth = t('paywall.perMonth', {
    price: yearlyPackage
      ? (yearlyPackage.product.pricePerMonthString ??
        withSymbol(formatNumber((yearlyPackage.product.price ?? 19.99) / 12), currencySymbol))
      : withSymbol(formatNumber(1.67), '$'),
  });
  const discountPercent = monthlyPackage && yearlyPackage
    ? Math.round(((monthlyPackage.product.price * 12 - yearlyPackage.product.price) / (monthlyPackage.product.price * 12)) * 100)
    : 67;

  // Billing date = 3 days from today (only relevant when trial eligible)
  const billingDate = new Date();
  billingDate.setDate(billingDate.getDate() + 3);
  const billingDateStr = billingDate.toLocaleDateString(appLocale(), {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  function handleMaybeLater() {
    track('paywall_closed', { source: paywallSource });
    if (navigation.canGoBack()) router.back();
    else router.replace('/(tabs)');
  }

  async function handlePurchase() {
    if (!userId) return;
    const pkg =
      selectedPlan === 'yearly'
        ? yearlyPackage
        : selectedPlan === 'lifetime'
          ? lifetimePackage
          : monthlyPackage;
    if (!pkg) {
      Alert.alert(
        t('paywall.notAvailableTitle'),
        t('paywall.notAvailableBody')
      );
      return;
    }
    setIsPurchasing(true);
    try {
      const { customerInfo } = await Purchases.purchasePackage(pkg);
      if (customerInfo.originalAppUserId !== userId) {
        Alert.alert(
          t('paywall.subscriptionFoundTitle'),
          t('paywall.subscriptionFoundBody'),
          [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('paywall.restoreInstead'), onPress: () => handleRestore() },
          ]
        );
        return;
      }
      const status = getStatusFromCustomerInfo(customerInfo);
      track('subscription_purchased', {
        plan: selectedPlan,
        with_trial: selectedPlan === 'yearly' && Boolean(trialEligible),
        status,
        source: paywallSource,
      });
      // Keep the paywall's promise: remind the user 1 day before Apple charges
      if (selectedPlan === 'yearly' && trialEligible) {
        void scheduleTrialEndingReminder();
      }
      // Best-effort update — webhook will sync if this fails
      try {
        if (authenticatedUserId) {
          await updateSubscription({ userId: authenticatedUserId, subscriptionStatus: status });
        }
      } catch {
        // Webhook will handle the sync
      }
      router.replace('/(tabs)');
    } catch (e: any) {
      if (!e.userCancelled) {
        Alert.alert(
          t('paywall.purchaseFailed'),
          e.message ?? t('common.somethingWrong')
        );
      }
    } finally {
      setIsPurchasing(false);
    }
  }

  async function handleRestore() {
    if (!userId) return;
    setIsPurchasing(true);
    try {
      const info = await restorePurchases();
      if (!info) throw new Error(t('paywall.couldNotRestore'));
      const status = getStatusFromCustomerInfo(info);

      if (status === 'none' || status === 'expired') {
        Alert.alert(
          t('paywall.noPurchasesTitle'),
          t('paywall.noPurchasesBody')
        );
        return;
      }

      const isTransfer = info.originalAppUserId !== userId;

      if (isTransfer) {
        Alert.alert(
          t('paywall.transferTitle'),
          t('paywall.transferBody'),
          [
            { text: t('common.cancel'), style: 'cancel' },
            {
              text: t('paywall.transferRestore'),
              onPress: async () => {
                try {
                  if (authenticatedUserId) {
                    await updateSubscription({
                      userId: authenticatedUserId,
                      subscriptionStatus: status,
                    });
                  }
                } catch {
                  // Webhook will handle the sync
                }
                router.replace('/(tabs)');
              },
            },
          ]
        );
      } else {
        try {
          if (authenticatedUserId) {
            await updateSubscription({ userId: authenticatedUserId, subscriptionStatus: status });
          }
        } catch {
          // Webhook will handle the sync
        }
        router.replace('/(tabs)');
      }
    } catch (e: any) {
      Alert.alert(t('paywall.restoreFailed'), e.message ?? t('common.somethingWrong'));
    } finally {
      setIsPurchasing(false);
    }
  }

  async function handleSignOut() {
    Alert.alert(t('paywall.signOut'), t('paywall.signOutBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('paywall.signOut'),
        style: 'destructive',
        onPress: async () => {
          await Purchases.logOut().catch(() => {});
          await authClient.signOut();
          router.replace('/sign-in');
        },
      },
    ]);
  }

  function handleDeleteAccount() {
    Alert.alert(
      t('settings.deleteAccount'),
      t('settings.deleteAccountBody'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('settings.deleteAccount'),
          style: 'destructive',
          onPress: async () => {
            const userId = session?.user?.id;
            if (!userId) return;
            setIsDeleting(true);
            try {
              await deleteAccount(userId);
              router.replace('/sign-in');
            } catch (e) {
              console.error('[Paywall] Delete account failed:', e);
              setIsDeleting(false);
            }
          },
        },
      ]
    );
  }

  if (isDeleting) {
    return (
      <View className='flex-1 bg-white items-center justify-center'>
        <ActivityIndicator size='large' color='#000' />
        <Text className='text-neutral-500 text-[14px] mt-4'>
          {t('paywall.deletingAccount')}
        </Text>
      </View>
    );
  }

  return (
    <View className='flex-1 bg-white'>
      {/* Header */}
      <View className='flex-row items-center justify-between px-5 pt-4 pb-2'>
        <Pressable
          onPress={handleMaybeLater}
          hitSlop={12}
          className='w-9 h-9 items-center justify-center'
        >
          <Feather name='chevron-left' size={24} color='#000' />
        </Pressable>
        <Pressable onPress={handleRestore} hitSlop={12} disabled={isPurchasing}>
          <Text
            className={`text-[15px] ${isPurchasing ? 'text-neutral-300' : 'text-neutral-500'}`}
          >
            {t('paywall.restore')}
          </Text>
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      >
        {/* Title */}
        <View style={{ height: 88, marginTop: 20, paddingHorizontal: 24 }}>
          {trialEligible ? (
            <>
              {/* Yearly trial title */}
              <Animated.View
                style={{
                  position: 'absolute',
                  left: 24,
                  right: 24,
                  opacity: yearlyOpacity,
                }}
              >
                <Text className='text-[30px] font-extrabold text-black text-center leading-9'>
                  {t('paywall.trialTitle')}
                </Text>
              </Animated.View>
              {/* Monthly title */}
              <Animated.View
                style={{
                  position: 'absolute',
                  left: 24,
                  right: 24,
                  opacity: monthlyOpacity,
                }}
              >
                <Text className='text-[30px] font-extrabold text-black text-center leading-9'>
                  {t('paywall.subscribeTitle')}
                </Text>
              </Animated.View>
              {/* Lifetime title */}
              <Animated.View
                style={{
                  position: 'absolute',
                  left: 24,
                  right: 24,
                  opacity: lifetimeOpacity,
                }}
              >
                <Text className='text-[30px] font-extrabold text-black text-center leading-9'>
                  {t('paywall.lifetimeTitle')}
                </Text>
              </Animated.View>
            </>
          ) : (
            // No trial — same title for both plans
            <Text className='text-[30px] font-extrabold text-black text-center leading-9'>
              {t('paywall.subscribeTitle')}
            </Text>
          )}
        </View>

        {/* Middle content */}
        <View style={{ height: 250, marginTop: 24, marginHorizontal: 24 }}>
          {trialEligible ? (
            <>
              {/* Yearly: timeline */}
              <Animated.View
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  opacity: yearlyOpacity,
                }}
              >
                {TIMELINE_STEPS.map((step, i) => {
                  const isLast = i === TIMELINE_STEPS.length - 1;
                  const description =
                    step.description ??
                    t('paywall.stepBillingBody', { date: billingDateStr });
                  return (
                    <View key={i} className='flex-row gap-4'>
                      <View className='items-center' style={{ width: 44 }}>
                        <View
                          style={{ backgroundColor: step.color }}
                          className='w-11 h-11 rounded-full items-center justify-center'
                        >
                          <Feather
                            name={step.icon as any}
                            size={19}
                            color='#fff'
                          />
                        </View>
                        {!isLast && (
                          <View
                            style={{
                              width: 3,
                              flex: 1,
                              minHeight: 36,
                              backgroundColor: i === 1 ? '#D4D4D4' : '#F97316',
                              opacity: i === 1 ? 1 : 0.45,
                            }}
                          />
                        )}
                      </View>
                      <View className='flex-1 pb-6'>
                        <Text className='text-[16px] font-bold text-black'>
                          {step.title}
                        </Text>
                        <Text className='text-[13px] text-neutral-500 mt-1 leading-5'>
                          {description}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </Animated.View>

              {/* Monthly: features */}
              <Animated.View
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  opacity: nonYearlyOpacity,
                }}
              >
                <View className='bg-neutral-50 rounded-2xl p-5'>
                  {FEATURES.map((f, i) => (
                    <View
                      key={i}
                      className={`flex-row items-center gap-3 ${i > 0 ? 'mt-3' : ''}`}
                    >
                      <View className='w-5 h-5 rounded-full bg-black items-center justify-center'>
                        <Feather name='check' size={11} color='#fff' />
                      </View>
                      <Text className='text-[14px] text-black font-medium'>
                        {f}
                      </Text>
                    </View>
                  ))}
                </View>
              </Animated.View>
            </>
          ) : (
            // No trial — show features for both plans
            <View className='bg-neutral-50 rounded-2xl p-5'>
              {FEATURES.map((f, i) => (
                <View
                  key={i}
                  className={`flex-row items-center gap-3 ${i > 0 ? 'mt-3' : ''}`}
                >
                  <View className='w-5 h-5 rounded-full bg-black items-center justify-center'>
                    <Feather name='check' size={11} color='#fff' />
                  </View>
                  <Text className='text-[14px] text-black font-medium'>
                    {f}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Plan cards */}
        <View className='flex-row mx-5 mt-2 gap-3'>
          {/* Monthly */}
          <Pressable
            onPress={() => setSelectedPlan('monthly')}
            style={{
              flex: 1,
              borderRadius: 16,
              borderWidth: 2,
              borderColor: selectedPlan === 'monthly' ? '#000' : '#E5E5E5',
              padding: 16,
              backgroundColor: '#fff',
            }}
          >
            <Text className='text-[14px] font-semibold text-black'>
              {t('paywall.monthly')}
            </Text>
            <Text className='text-[14px] font-bold text-black mt-1'>
              {t('paywall.perMonth', { price: monthlyPrice })}
            </Text>
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 11,
                marginTop: 10,
                borderWidth: 2,
                borderColor: selectedPlan === 'monthly' ? '#000' : '#ccc',
                backgroundColor:
                  selectedPlan === 'monthly' ? '#000' : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {selectedPlan === 'monthly' && (
                <Feather name='check' size={12} color='#fff' />
              )}
            </View>
          </Pressable>

          {/* Yearly */}
          <Pressable
            onPress={() => setSelectedPlan('yearly')}
            style={{
              flex: 1,
              borderRadius: 16,
              borderWidth: 2,
              borderColor: selectedPlan === 'yearly' ? '#000' : '#E5E5E5',
              padding: 16,
              backgroundColor: '#fff',
            }}
          >
            {trialEligible && (
              <View
                style={{
                  position: 'absolute',
                  top: -13,
                  left: 0,
                  right: 0,
                  alignItems: 'center',
                }}
              >
                <View className='bg-black rounded-full px-3 py-1'>
                  <Text className='text-white text-[11px] font-bold tracking-wide'>
                    {t('paywall.threeDaysFree')}
                  </Text>
                </View>
              </View>
            )}
            <Text className='text-[14px] font-semibold text-black'>{t('paywall.yearly')}</Text>
            <Text className='text-[14px] font-bold text-black mt-1'>
              {yearlyPerMonth}
            </Text>
            <Text className='text-[11px] text-neutral-400 mt-0.5'>
              {t('paywall.saveVsMonthly', { percent: discountPercent })}
            </Text>
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 11,
                marginTop: 10,
                borderWidth: 2,
                borderColor: '#000',
                backgroundColor:
                  selectedPlan === 'yearly' ? '#000' : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {selectedPlan === 'yearly' && (
                <Feather name='check' size={12} color='#fff' />
              )}
            </View>
          </Pressable>
        </View>

        {/* Lifetime — one-time purchase, only when RevenueCat offers it */}
        {lifetimePackage && (
          <Pressable
            onPress={() => setSelectedPlan('lifetime')}
            className='mx-5 mt-3'
            style={{
              borderRadius: 16,
              borderWidth: 2,
              borderColor: selectedPlan === 'lifetime' ? '#000' : '#E5E5E5',
              paddingVertical: 14,
              paddingHorizontal: 16,
              backgroundColor: '#fff',
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <View style={{ flex: 1 }}>
              <Text className='text-[14px] font-semibold text-black'>
                {t('paywall.lifetime')}
              </Text>
              <Text className='text-[11px] text-neutral-400 mt-0.5'>
                {t('paywall.lifetimeNote')}
              </Text>
            </View>
            <Text className='text-[14px] font-bold text-black mr-3'>{lifetimePrice}</Text>
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 11,
                borderWidth: 2,
                borderColor: selectedPlan === 'lifetime' ? '#000' : '#ccc',
                backgroundColor: selectedPlan === 'lifetime' ? '#000' : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {selectedPlan === 'lifetime' && (
                <Feather name='check' size={12} color='#fff' />
              )}
            </View>
          </Pressable>
        )}

        {/* No payment due — only when trial eligible and yearly selected */}
        <View
          style={{
            height: 32,
            alignItems: 'center',
            justifyContent: 'center',
            marginTop: 12,
          }}
        >
          {trialEligible && (
            <Animated.View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                opacity: yearlyOpacity,
              }}
            >
              <Feather name='check' size={14} color='#000' />
              <Text className='text-[14px] font-semibold text-black'>
                {t('paywall.noPaymentDue')}
              </Text>
            </Animated.View>
          )}
        </View>

        {/* CTA Button */}
        <Pressable
          onPress={handlePurchase}
          disabled={isPurchasing}
          className='mx-5 bg-black rounded-2xl mt-3'
          style={{ height: 56, alignItems: 'center', justifyContent: 'center', opacity: isPurchasing ? 0.7 : 1 }}
        >
          {isPurchasing ? (
            <ActivityIndicator color='#fff' />
          ) : trialEligible ? (
            <>
              <Animated.Text
                style={{
                  color: '#fff',
                  fontSize: 16,
                  fontWeight: '700',
                  opacity: yearlyOpacity,
                  position: 'absolute',
                }}
              >
                {t('paywall.startTrial')}
              </Animated.Text>
              <Animated.Text
                style={{
                  color: '#fff',
                  fontSize: 16,
                  fontWeight: '700',
                  opacity: monthlyOpacity,
                  position: 'absolute',
                }}
              >
                {t('paywall.subscribeMonthly', { price: monthlyPrice })}
              </Animated.Text>
              <Animated.Text
                style={{
                  color: '#fff',
                  fontSize: 16,
                  fontWeight: '700',
                  opacity: lifetimeOpacity,
                  position: 'absolute',
                }}
              >
                {t('paywall.buyLifetime', { price: lifetimePrice })}
              </Animated.Text>
            </>
          ) : (
            <>
              <Animated.Text
                style={{
                  color: '#fff',
                  fontSize: 16,
                  fontWeight: '700',
                  opacity: yearlyOpacity,
                  position: 'absolute',
                }}
              >
                {t('paywall.subscribeYearly', { price: yearlyPrice })}
              </Animated.Text>
              <Animated.Text
                style={{
                  color: '#fff',
                  fontSize: 16,
                  fontWeight: '700',
                  opacity: monthlyOpacity,
                  position: 'absolute',
                }}
              >
                {t('paywall.subscribeMonthly', { price: monthlyPrice })}
              </Animated.Text>
              <Animated.Text
                style={{
                  color: '#fff',
                  fontSize: 16,
                  fontWeight: '700',
                  opacity: lifetimeOpacity,
                  position: 'absolute',
                }}
              >
                {t('paywall.buyLifetime', { price: lifetimePrice })}
              </Animated.Text>
            </>
          )}
        </Pressable>

        {/* Legal */}
        <View
          style={{
            height: 36,
            marginTop: 8,
            paddingHorizontal: 32,
            justifyContent: 'center',
          }}
        >
          {trialEligible ? (
            <>
              <Animated.Text
                style={{
                  color: '#a3a3a3',
                  fontSize: 11,
                  textAlign: 'center',
                  lineHeight: 16,
                  opacity: yearlyOpacity,
                  position: 'absolute',
                  left: 32,
                  right: 32,
                }}
              >
                {t('paywall.legalTrial', { price: yearlyPrice, perMonth: yearlyPerMonth, date: billingDateStr })}
              </Animated.Text>
              <Animated.Text
                style={{
                  color: '#a3a3a3',
                  fontSize: 11,
                  textAlign: 'center',
                  lineHeight: 16,
                  opacity: monthlyOpacity,
                  position: 'absolute',
                  left: 32,
                  right: 32,
                }}
              >
                {t('paywall.legalMonthly', { price: monthlyPrice })}
              </Animated.Text>
              <Animated.Text
                style={{
                  color: '#a3a3a3',
                  fontSize: 11,
                  textAlign: 'center',
                  lineHeight: 16,
                  opacity: lifetimeOpacity,
                  position: 'absolute',
                  left: 32,
                  right: 32,
                }}
              >
                {t('paywall.legalLifetime', { price: lifetimePrice })}
              </Animated.Text>
            </>
          ) : (
            <>
              <Animated.Text
                style={{
                  color: '#a3a3a3',
                  fontSize: 11,
                  textAlign: 'center',
                  lineHeight: 16,
                  opacity: yearlyOpacity,
                  position: 'absolute',
                  left: 32,
                  right: 32,
                }}
              >
                {t('paywall.legalYearly', { price: yearlyPrice, perMonth: yearlyPerMonth })}
              </Animated.Text>
              <Animated.Text
                style={{
                  color: '#a3a3a3',
                  fontSize: 11,
                  textAlign: 'center',
                  lineHeight: 16,
                  opacity: monthlyOpacity,
                  position: 'absolute',
                  left: 32,
                  right: 32,
                }}
              >
                {t('paywall.legalMonthly', { price: monthlyPrice })}
              </Animated.Text>
              <Animated.Text
                style={{
                  color: '#a3a3a3',
                  fontSize: 11,
                  textAlign: 'center',
                  lineHeight: 16,
                  opacity: lifetimeOpacity,
                  position: 'absolute',
                  left: 32,
                  right: 32,
                }}
              >
                {t('paywall.legalLifetime', { price: lifetimePrice })}
              </Animated.Text>
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
