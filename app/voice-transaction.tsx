import { authClient } from '@/lib/auth-client';
import { useCachedAccounts } from '@/lib/hooks/useCachedAccounts';
import { useCachedCurrency } from '@/lib/hooks/useCachedCurrency';
import { enqueue } from '@/lib/offlineQueue';
import { usePendingStore } from '@/lib/stores/usePendingStore';
import { formatCurrency } from '@/lib/utils/currency';
import { appLocale, currentLanguage, defaultName, t } from '@/lib/i18n';
import { parseVoiceInput, type Parsed } from '@/lib/voiceParser';
import { localDateString } from '@/lib/utils/date';
import { Feather } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { router, useNavigation } from 'expo-router';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const STORED_USER_ID_KEY = 'spendler_user_id';

// ── Parser: see lib/voiceParser.ts (en/de/fr/ja) ──────────────────────────────

// ── Equalizer bars ────────────────────────────────────────────────────────────

const BAR_COUNT = 5;
const BAR_MAX_H = 48;
const BAR_MIN_H = 4;
const BAR_SPEEDS = [700, 500, 900, 600, 800];
const BAR_DELAYS = [0, 150, 80, 220, 60];

function EqualizerBars({ active }: { active: boolean }) {
  const heights = useRef(
    Array.from({ length: BAR_COUNT }, () => new Animated.Value(BAR_MIN_H))
  ).current;
  const anims = useRef<(Animated.CompositeAnimation | null)[]>(
    Array(BAR_COUNT).fill(null)
  ).current;

  useEffect(() => {
    heights.forEach((h, i) => {
      anims[i]?.stop();
      if (active) {
        const randomTarget = () =>
          BAR_MIN_H + Math.random() * (BAR_MAX_H - BAR_MIN_H);
        anims[i] = Animated.loop(
          Animated.sequence([
            Animated.delay(BAR_DELAYS[i]),
            Animated.timing(h, {
              toValue: randomTarget(),
              duration: BAR_SPEEDS[i],
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: false,
            }),
            Animated.timing(h, {
              toValue: randomTarget(),
              duration: BAR_SPEEDS[i],
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: false,
            }),
          ])
        );
        anims[i]!.start();
      } else {
        Animated.timing(h, {
          toValue: BAR_MIN_H,
          duration: 300,
          easing: Easing.out(Easing.ease),
          useNativeDriver: false,
        }).start();
      }
    });
    return () => anims.forEach((a) => a?.stop());
  }, [active]);

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        height: BAR_MAX_H + 8,
      }}
    >
      {heights.map((h, i) => (
        <Animated.View
          key={i}
          style={{
            width: 4,
            height: h,
            borderRadius: 3,
            backgroundColor: active
              ? 'rgba(255,255,255,0.9)'
              : 'rgba(255,255,255,0.2)',
          }}
        />
      ))}
    </View>
  );
}

// ── Success card ──────────────────────────────────────────────────────────────

function SuccessCard({
  parsed,
  symbol,
  accountName,
}: {
  parsed: Parsed;
  /** currency code */
  symbol: string;
  accountName: string;
}) {
  const slideY = useRef(new Animated.Value(40)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(slideY, {
        toValue: 0,
        damping: 20,
        stiffness: 200,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 250,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const amountColor = parsed.isExpense ? '#ef4444' : '#22c55e';
  const amountStr = (parsed.isExpense ? '-' : '+') + formatCurrency(parsed.amount, symbol);

  return (
    <Animated.View
      style={{
        marginTop: 28,
        width: '100%',
        opacity,
        transform: [{ translateY: slideY }],
      }}
    >
      <View
        style={{
          backgroundColor: '#111',
          borderRadius: 24,
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.08)',
          overflow: 'hidden',
        }}
      >
        {/* Colour accent strip */}
        <View
          style={{
            height: 4,
            backgroundColor: amountColor,
            width: '100%',
          }}
        />

        <View style={{ padding: 24 }}>
          {/* Amount */}
          <Text
            style={{
              fontSize: 42,
              fontWeight: 'bold',
              color: amountColor,
              letterSpacing: -1,
            }}
          >
            {amountStr}
          </Text>

          {/* Title */}
          <Text
            style={{
              fontSize: 18,
              fontWeight: '600',
              color: '#fff',
              marginTop: 6,
            }}
          >
            {parsed.title}
          </Text>

          {/* Note */}
          {!!parsed.note && (
            <Text
              style={{
                fontSize: 13,
                color: 'rgba(255,255,255,0.4)',
                marginTop: 4,
              }}
            >
              {parsed.note}
            </Text>
          )}

          {/* Divider */}
          <View
            style={{
              height: 1,
              backgroundColor: 'rgba(255,255,255,0.07)',
              marginVertical: 16,
            }}
          />

          {/* Bottom row */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            {/* Category badge */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: 'rgba(255,255,255,0.07)',
                borderRadius: 8,
                paddingHorizontal: 10,
                paddingVertical: 5,
              }}
            >
              <Feather name='tag' size={11} color='rgba(255,255,255,0.4)' />
              <Text style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)' }}>
                {t('add.categorizing')}
              </Text>
            </View>

            {/* Account */}
            {!!accountName && (
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
              >
                <Feather
                  name='credit-card'
                  size={11}
                  color='rgba(255,255,255,0.3)'
                />
                <Text style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)' }}>
                  {defaultName(accountName)}
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

// ── Screen ────────────────────────────────────────────────────────────────────

type Status =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'success'
  | 'error'
  | 'no_match';

export default function VoiceTransactionScreen() {
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? '';
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const accounts = useCachedAccounts();
  const currency = useCachedCurrency();
  const addPending = usePendingStore((s) => s.add);
  const requestSync = usePendingStore((s) => s.requestSync);

  const [status, setStatus] = useState<Status>('idle');
  const [transcript, setTranscript] = useState('');
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const statusRef = useRef<Status>('idle');
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasAutoStarted = useRef(false);

  const micScale = useRef(new Animated.Value(1)).current;
  const micPulse = useRef<Animated.CompositeAnimation | null>(null);

  function goBack() {
    if (navigation.canGoBack()) router.back();
    else router.replace('/(tabs)');
  }

  function updateStatus(s: Status) {
    statusRef.current = s;
    setStatus(s);
  }

  // Auto-start on mount
  useEffect(() => {
    if (hasAutoStarted.current) return;
    hasAutoStarted.current = true;
    const timer = setTimeout(() => startListening(), 400);
    return () => clearTimeout(timer);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      timeoutRef.current && clearTimeout(timeoutRef.current);
      try {
        ExpoSpeechRecognitionModule.stop();
      } catch {}
    };
  }, []);

  // Mic button pulse
  useEffect(() => {
    if (status === 'listening') {
      micPulse.current = Animated.loop(
        Animated.sequence([
          Animated.timing(micScale, {
            toValue: 1.12,
            duration: 600,
            useNativeDriver: true,
          }),
          Animated.timing(micScale, {
            toValue: 1,
            duration: 600,
            useNativeDriver: true,
          }),
        ])
      );
      micPulse.current.start();
    } else {
      micPulse.current?.stop();
      Animated.timing(micScale, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }).start();
    }
  }, [status]);

  useSpeechRecognitionEvent('result', (e) => {
    const text = e.results[0]?.transcript ?? '';
    setTranscript(text);
    timeoutRef.current && clearTimeout(timeoutRef.current);
    if (!e.isFinal) {
      timeoutRef.current = setTimeout(() => {
        if (statusRef.current === 'listening') {
          ExpoSpeechRecognitionModule.stop();
        }
      }, 2000);
    }
  });

  useSpeechRecognitionEvent('end', () => {
    if (statusRef.current !== 'listening') return;
    timeoutRef.current && clearTimeout(timeoutRef.current);
    updateStatus('processing');
  });

  useSpeechRecognitionEvent('error', (e) => {
    if (statusRef.current === 'success') return;
    timeoutRef.current && clearTimeout(timeoutRef.current);
    const msg =
      e.error === 'no-speech'
        ? t('voice.noSpeech')
        : e.error === 'not-allowed'
          ? t('voice.micDenied')
          : t('voice.errorTapRetry');
    setErrorMsg(msg);
    updateStatus('error');
  });

  // Process once status hits 'processing'
  useEffect(() => {
    if (status !== 'processing') return;
    if (!transcript.trim()) {
      updateStatus('no_match');
      return;
    }
    const result = parseVoiceInput(transcript, currentLanguage());
    if (!result) {
      updateStatus('no_match');
      return;
    }
    setParsed(result);
    saveTransaction(result);
  }, [status]);

  async function saveTransaction(p: Parsed) {
    try {
      const resolvedUserId =
        userId || (await AsyncStorage.getItem(STORED_USER_ID_KEY)) || '';
      if (!resolvedUserId) {
        setErrorMsg(t('voice.notSignedIn'));
        updateStatus('error');
        return;
      }
      const accountId = accounts[0]?._id ?? '';
      const accountName = accounts[0]?.name ?? '';
      const accountIcon = (accounts[0] as any)?.icon ?? 'credit-card';
      const localId = Crypto.randomUUID();

      const pending = {
        localId,
        userId: resolvedUserId,
        title: p.title,
        amount: p.isExpense ? -p.amount : p.amount,
        note: p.note,
        date: localDateString(),
        categoryId: '',
        accountId,
        categoryName: t('add.categorizing'),
        categoryIcon: 'tag',
        accountName,
        accountIcon,
        createdAt: new Date().toISOString(),
        retries: 0,
      };

      addPending(pending as any);
      await enqueue(pending as any);
      requestSync();
      updateStatus('success');
      setTimeout(() => goBack(), 1500);
    } catch {
      setErrorMsg(t('voice.saveFailed'));
      updateStatus('error');
    }
  }

  async function startListening() {
    const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!perm.granted) {
      setErrorMsg(t('voice.micDenied'));
      updateStatus('error');
      return;
    }
    setTranscript('');
    setParsed(null);
    setErrorMsg('');
    updateStatus('listening');
    ExpoSpeechRecognitionModule.start({
      // Recognize speech in the app's language (de-DE, ja-JP, fr-FR…)
      lang: appLocale(),
      interimResults: true,
      continuous: false,
    });
    timeoutRef.current = setTimeout(() => {
      if (statusRef.current === 'listening') ExpoSpeechRecognitionModule.stop();
    }, 8000);
  }

  function stopListening() {
    timeoutRef.current && clearTimeout(timeoutRef.current);
    ExpoSpeechRecognitionModule.stop();
    updateStatus('processing');
  }

  const symbol = currency;
  const isListening = status === 'listening';
  const isProcessing = status === 'processing';
  const isSuccess = status === 'success';
  const isError = status === 'error' || status === 'no_match';
  const canTap = !isProcessing && !isSuccess;

  const micBg = isSuccess
    ? '#22c55e'
    : isListening
      ? '#ffffff'
      : isError
        ? 'rgba(239,68,68,0.2)'
        : 'rgba(255,255,255,0.1)';

  const micColor = isListening ? '#000' : '#fff';

  const labelMap: Record<Status, string> = {
    idle: t('voice.starting'),
    listening: t('voice.listening'),
    processing: t('voice.processing'),
    success: t('voice.saved'),
    error: errorMsg || t('voice.error'),
    no_match: t('voice.noMatch'),
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {/* Close */}
      <Pressable
        onPress={goBack}
        style={{
          position: 'absolute',
          top: insets.top + 16,
          right: 20,
          width: 36,
          height: 36,
          borderRadius: 18,
          backgroundColor: 'rgba(255,255,255,0.1)',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 10,
        }}
      >
        <Feather name='x' size={18} color='rgba(255,255,255,0.7)' />
      </Pressable>

      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 32,
        }}
      >
        {/* Equalizer bars */}
        <EqualizerBars active={isListening} />

        {/* Mic button */}
        <Pressable
          onPress={isListening ? stopListening : startListening}
          disabled={!canTap}
          style={{ marginTop: 40 }}
        >
          <Animated.View
            style={{
              width: 80,
              height: 80,
              borderRadius: 40,
              backgroundColor: micBg,
              alignItems: 'center',
              justifyContent: 'center',
              transform: [{ scale: micScale }],
            }}
          >
            {isSuccess ? (
              <Feather name='check' size={32} color='#fff' />
            ) : isProcessing ? (
              <Feather name='loader' size={28} color='rgba(255,255,255,0.6)' />
            ) : (
              <Feather name='mic' size={30} color={micColor} />
            )}
          </Animated.View>
        </Pressable>

        {/* Status label */}
        <Text
          style={{
            color: isSuccess
              ? '#22c55e'
              : isError
                ? '#ef4444'
                : 'rgba(255,255,255,0.55)',
            fontSize: 14,
            fontWeight: '500',
            marginTop: 24,
            textAlign: 'center',
          }}
        >
          {labelMap[status]}
        </Text>

        {/* Live transcript pill */}
        {(isListening || isProcessing) && !!transcript && (
          <View
            style={{
              marginTop: 20,
              backgroundColor: 'rgba(255,255,255,0.07)',
              borderRadius: 12,
              paddingHorizontal: 16,
              paddingVertical: 10,
            }}
          >
            <Text
              style={{
                color: 'rgba(255,255,255,0.5)',
                fontSize: 13,
                textAlign: 'center',
              }}
            >
              {t('common.quoted', { text: transcript })}
            </Text>
          </View>
        )}

        {/* Success card */}
        {isSuccess && parsed && (
          <SuccessCard
            parsed={parsed}
            symbol={symbol}
            accountName={accounts[0]?.name ?? ''}
          />
        )}

        {/* Idle / error hint */}
        {(status === 'idle' || isError) && (
          <Text
            style={{
              color: 'rgba(255,255,255,0.2)',
              fontSize: 12,
              marginTop: 48,
              textAlign: 'center',
              lineHeight: 20,
            }}
          >
            {t('voice.hint')}
          </Text>
        )}
      </View>
    </View>
  );
}
