import { BillingDayPicker } from '@/components/BillingDayPicker';
import { api } from '@/convex/_generated/api';
import { authClient } from '@/lib/auth-client';
import { useAuthenticatedUserId } from '@/lib/hooks/useAuthenticatedUserId';
import { useCachedCurrency } from '@/lib/hooks/useCachedCurrency';
import type { FeatherIcon } from '@/lib/models/types';
import { formatCurrency, parseAmount } from '@/lib/utils/currency';
import { formatDateMedium, formatDateShort } from '@/lib/utils/date';
import { defaultName, t } from '@/lib/i18n';
import { Trans } from 'react-i18next';
import {
  cancelRecurringReminder,
  scheduleRecurringReminder,
} from '@/lib/utils/notifications';
import { Feather } from '@expo/vector-icons';
import { useAction, useMutation, useQuery } from 'convex/react';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const GOAL_ICONS: { icon: FeatherIcon; label: string }[] = [
  { icon: 'shield', label: 'Emergency' },
  { icon: 'heart', label: 'Health' },
  { icon: 'home', label: 'Home' },
  { icon: 'monitor', label: 'Tech' },
  { icon: 'map', label: 'Travel' },
  { icon: 'book', label: 'Education' },
  { icon: 'gift', label: 'Gift' },
  { icon: 'target', label: 'Other' },
];

const GOAL_COLORS = [
  '#000000',
  '#525252',
  '#A3A3A3',
  '#059669',
  '#2563EB',
  '#DC2626',
];

export default function SubscriptionsScreen() {
  const insets = useSafeAreaInsets();
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id;
  const authenticatedUserId = useAuthenticatedUserId();

  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newFreq, setNewFreq] = useState<'monthly' | 'yearly'>('monthly');
  const [showCalendar, setShowCalendar] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  // Sinking fund options (only for yearly)
  const [isSinkingFund, setIsSinkingFund] = useState(false);
  const [goalIcon, setGoalIcon] = useState<FeatherIcon>('target');
  const [goalColor, setGoalColor] = useState('#000000');
  const payments = useQuery(
    api.recurring.list,
    authenticatedUserId ? { userId: authenticatedUserId } : 'skip'
  );

  // Category picker — store ID only, derive live object from query to avoid stale ref crash
  const [editingCategoryPaymentId, setEditingCategoryPaymentId] = useState<
    string | null
  >(null);
  const editingCategoryFor =
    (payments ?? []).find((p) => p._id === editingCategoryPaymentId) ?? null;
  const categories = useQuery(
    api.categories.list,
    authenticatedUserId ? { userId: authenticatedUserId } : 'skip'
  );
  const prefs = useQuery(
    api.preferences.get,
    authenticatedUserId ? { userId: authenticatedUserId } : 'skip'
  );

  const createPayment = useMutation(api.recurring.create);
  const categorizePayment = useAction(
    api.categorize.categorizeRecurringPayment
  );
  const createLinkedSinkingFund = useMutation(
    api.recurring.createLinkedSinkingFund
  );
  const togglePause = useMutation(api.recurring.togglePause);
  const removePayment = useMutation(api.recurring.remove);
  const updateCategory = useMutation(api.recurring.updateCategory);

  const currency = useCachedCurrency();

  const active = (payments ?? []).filter((p) => !p.isPaused);
  const paused = (payments ?? []).filter((p) => p.isPaused);

  function resetModal() {
    setNewName('');
    setNewAmount('');
    setNewFreq('monthly');
    setIsSinkingFund(false);
    setGoalIcon('target');
    setGoalColor('#000000');
    setShowCalendar(false);
    setSelectedDate(null);
    setShowAdd(false);
  }

  async function handleAdd() {
    if (!userId || !newName.trim()) return;
    const amount = parseAmount(newAmount);
    if (!amount || amount <= 0) return;

    const billingDay = selectedDate
      ? Number(selectedDate.slice(8, 10))
      : undefined;
    const purchasedAt = selectedDate ?? undefined;

    if (newFreq === 'yearly' && isSinkingFund) {
      await createLinkedSinkingFund({
        userId,
        name: newName.trim(),
        amount,
        goalIcon,
        goalColor,
      });
    } else {
      const id = await createPayment({
        userId,
        name: newName.trim(),
        amount,
        frequency: newFreq,
        billingDay,
        purchasedAt,
      });
      if (id) {
        // Schedule local reminder notification 1 day before billing day
        if (billingDay)
          void scheduleRecurringReminder(
            String(id),
            newName.trim(),
            billingDay
          );
        // Auto-categorize in background — Convex reactivity updates the card when done
        void categorizePayment({
          userId,
          recurringPaymentId: String(id),
          name: newName.trim(),
        });
      }
    }
    resetModal();
  }

  function handleDelete(payment: any) {
    Alert.alert(
      t('subs.deleteTitle'),
      payment.linkedGoalId
        ? t('subs.deleteLinkedBody', { name: payment.name })
        : t('subs.deleteBody', { name: payment.name }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            void cancelRecurringReminder(String(payment._id));
            removePayment({ id: payment._id });
          },
        },
      ]
    );
  }

  const catMap = new Map((categories ?? []).map((c) => [c._id, c]));

  function renderCard(payment: any) {
    const isPaused = payment.isPaused === true;
    const isSinkingFundLinked = !!payment.linkedGoalId;
    const category = payment.categoryId
      ? (catMap.get(payment.categoryId) as any)
      : undefined;
    return (
      <View key={payment._id} className='bg-white rounded-2xl p-4 mb-3'>
        <View className='flex-row items-center gap-3'>
          <View className='w-11 h-11 rounded-2xl bg-neutral-100 items-center justify-center'>
            <Feather
              name={isSinkingFundLinked ? 'target' : 'repeat'}
              size={18}
              color='#000'
            />
          </View>

          <View className='flex-1'>
            <View className='flex-row items-center gap-2 flex-wrap'>
              <Text className='text-[15px] font-semibold text-black'>
                {payment.name}
              </Text>
              {isPaused && (
                <View className='bg-neutral-100 px-2 py-0.5 rounded-full'>
                  <Text className='text-[10px] font-medium text-neutral-400'>
                    {t('subs.paused')}
                  </Text>
                </View>
              )}
              {isSinkingFundLinked && (
                <View className='bg-emerald-50 px-2 py-0.5 rounded-full'>
                  <Text className='text-[10px] font-medium text-emerald-600'>
                    {t('subs.sinkingFund')}
                  </Text>
                </View>
              )}
            </View>
            <Text className='text-[12px] text-neutral-400 mt-0.5'>
              {payment.frequency === 'monthly' ? t('paywall.monthly') : t('paywall.yearly')} ·{' '}
              {isPaused
                ? t('subs.paused')
                : t('subs.next', { date: formatDateShort(payment.nextDue) })}
              {payment.billingDay
                ? ` · ${t('subs.renewsDay', { count: payment.billingDay, ordinal: true })}`
                : ''}
            </Text>
            {/* Category chip — tappable to edit */}
            <View className='flex-row mt-1.5'>
              <Pressable
                onPress={() => setEditingCategoryPaymentId(payment._id)}
                style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
              >
                {category ? (
                  <View
                    className='flex-row items-center gap-1 px-2 py-0.5 rounded-full'
                    style={{ backgroundColor: `${category.color}20` }}
                  >
                    <View
                      className='w-1.5 h-1.5 rounded-full'
                      style={{ backgroundColor: category.color }}
                    />
                    <Text
                      className='text-[11px] font-medium'
                      style={{ color: category.color }}
                    >
                      {defaultName(category.name)}
                    </Text>
                    <Feather
                      name='chevron-down'
                      size={9}
                      color={category.color}
                    />
                  </View>
                ) : (
                  <View className='flex-row items-center gap-1 px-2 py-0.5 rounded-full bg-neutral-100'>
                    <Text className='text-[11px] text-neutral-400'>
                      {t('add.categorizing')}
                    </Text>
                    <Feather name='chevron-down' size={9} color='#A3A3A3' />
                  </View>
                )}
              </Pressable>
            </View>
          </View>

          <View className='items-end'>
            <Text className='text-[15px] font-bold text-black'>
              {formatCurrency(payment.amount, currency)}
            </Text>
            {payment.frequency === 'yearly' && (
              <Text className='text-[11px] text-neutral-400'>
                {formatCurrency(payment.amount / 12, currency)}/mo
              </Text>
            )}
          </View>
        </View>

        {/* Actions */}
        <View className='flex-row gap-2 mt-3'>
          {!isSinkingFundLinked && (
            <Pressable
              onPress={() => togglePause({ id: payment._id })}
              className='flex-1 flex-row items-center justify-center rounded-xl py-2.5 gap-1.5 bg-neutral-100'
            >
              <Feather
                name={isPaused ? 'play' : 'pause'}
                size={13}
                color='#525252'
              />
              <Text className='text-[13px] font-medium text-neutral-600'>
                {isPaused ? t('subs.resume') : t('subs.pause')}
              </Text>
            </Pressable>
          )}
          <Pressable
            onPress={() => handleDelete(payment)}
            className='w-10 h-10 items-center justify-center rounded-xl bg-neutral-100'
          >
            <Feather name='trash-2' size={14} color='#A3A3A3' />
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <>
      <ScrollView
        className='flex-1 bg-neutral-50'
        contentContainerStyle={{}}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View className='px-6 pt-4 pb-2 flex-row items-center gap-3'>
          <Pressable
            onPress={() => router.back()}
            className='w-10 h-10 rounded-full bg-white items-center justify-center'
          >
            <Feather name='arrow-left' size={20} color='#000' />
          </Pressable>
          <Text className='flex-1 text-[22px] font-bold text-black tracking-tight'>
            {t('settings.subscriptions')}
          </Text>
          <Pressable
            onPress={() => setShowAdd(true)}
            className='w-10 h-10 rounded-full bg-white items-center justify-center'
          >
            <Feather name='plus' size={18} color='#000' />
          </Pressable>
        </View>

        {/* Monthly cost summary */}
        {(payments ?? []).length > 0 && (
          <View className='mx-6 mt-4 bg-black rounded-2xl p-5'>
            <Text className='text-neutral-400 text-[13px]'>{t('subs.monthlyCost')}</Text>
            <Text className='text-white text-[28px] font-bold tracking-tight mt-1'>
              {formatCurrency(
                active.reduce((sum, p) => {
                  if (p.frequency === 'monthly') return sum + p.amount;
                  return sum + p.amount / 12;
                }, 0),
                currency
              )}
            </Text>
            <Text className='text-neutral-500 text-[12px] mt-1'>
              {t('subs.activePausedCount', { active: active.length, paused: paused.length })}
            </Text>
          </View>
        )}

        {/* List */}
        <View className='px-6 mt-6'>
          {active.length === 0 && paused.length === 0 ? (
            <View className='bg-white rounded-2xl p-10 items-center'>
              <Feather name='repeat' size={32} color='#D4D4D4' />
              <Text className='text-neutral-400 text-[14px] mt-3 font-medium'>
                {t('subs.empty')}
              </Text>
              <Text className='text-neutral-300 text-[12px] mt-1'>
                {t('home.tapToAdd')}
              </Text>
            </View>
          ) : (
            <>
              {active.length > 0 && (
                <>
                  <Text className='text-[13px] font-semibold text-neutral-400 uppercase tracking-wider mb-3'>
                    {t('subs.active')}
                  </Text>
                  {active.map(renderCard)}
                </>
              )}
              {paused.length > 0 && (
                <>
                  <Text className='text-[13px] font-semibold text-neutral-400 uppercase tracking-wider mb-3 mt-4'>
                    {t('subs.paused')}
                  </Text>
                  {paused.map(renderCard)}
                </>
              )}
            </>
          )}
        </View>

        <View className='h-32' />
      </ScrollView>

      {/* Add Modal */}
      <Modal
        visible={showAdd}
        animationType='slide'
        presentationStyle='pageSheet'
        onRequestClose={resetModal}
      >
        <ScrollView
          className='flex-1 bg-neutral-50'
          contentContainerStyle={{ paddingBottom: 40 }}
          keyboardShouldPersistTaps='handled'
          showsVerticalScrollIndicator={false}
        >
          <View className='px-6 pt-5 pb-4 flex-row justify-between items-center border-b border-neutral-100'>
            <Text className='text-[18px] font-bold text-black'>
              {t('subs.addTitle')}
            </Text>
            <Pressable onPress={resetModal}>
              <Feather name='x' size={20} color='#000' />
            </Pressable>
          </View>

          <View className='px-6 pt-6'>
            {/* Name */}
            <Text className='text-[13px] font-medium text-neutral-500 mb-2'>
              {t('subs.name')}
            </Text>
            <View className='bg-white rounded-2xl px-4 py-3.5 mb-5'>
              <TextInput
                value={newName}
                onChangeText={setNewName}
                placeholder={t('subs.namePlaceholder')}
                placeholderTextColor='#D4D4D4'
                className='text-[16px] text-black'
                autoFocus
              />
            </View>

            {/* Amount */}
            <Text className='text-[13px] font-medium text-neutral-500 mb-2'>
              {t('people.amount')}
            </Text>
            <View className='bg-white rounded-2xl px-4 py-3 flex-row items-center gap-2 mb-5'>
              <Text className='text-[18px] text-neutral-300 font-medium'>
                {currency}
              </Text>
              <TextInput
                value={newAmount}
                onChangeText={setNewAmount}
                placeholder='0'
                placeholderTextColor='#D4D4D4'
                keyboardType='numeric'
                className='flex-1 text-[24px] font-bold text-black'
              />
            </View>

            {/* Frequency */}
            <Text className='text-[13px] font-medium text-neutral-500 mb-2'>
              {t('subs.frequency')}
            </Text>
            <View className='flex-row gap-3 mb-5'>
              <Pressable
                onPress={() => {
                  setNewFreq('monthly');
                  setIsSinkingFund(false);
                }}
                className={`flex-1 py-3 rounded-xl items-center ${newFreq === 'monthly' ? 'bg-black' : 'bg-white'}`}
              >
                <Text
                  className={`text-[14px] font-semibold ${newFreq === 'monthly' ? 'text-white' : 'text-black'}`}
                >
                  {t('paywall.monthly')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setNewFreq('yearly')}
                className={`flex-1 py-3 rounded-xl items-center ${newFreq === 'yearly' ? 'bg-black' : 'bg-white'}`}
              >
                <Text
                  className={`text-[14px] font-semibold ${newFreq === 'yearly' ? 'text-white' : 'text-black'}`}
                >
                  {t('paywall.yearly')}
                </Text>
              </Pressable>
            </View>

            {/* Billing date */}
            <Text className='text-[13px] font-medium text-neutral-500 mb-1'>
              {t('subs.billingDate')}
            </Text>
            <Text className='text-[11px] text-neutral-400 mb-3'>
              {t('subs.billingDateHint')}
            </Text>
            <Pressable
              onPress={() => setShowCalendar(!showCalendar)}
              className='bg-white rounded-2xl px-4 py-3.5 mb-2 flex-row items-center justify-between'
            >
              <Text
                className={
                  selectedDate
                    ? 'text-[15px] text-black font-medium'
                    : 'text-[15px] text-neutral-300'
                }
              >
                {selectedDate
                  ? formatDateMedium(selectedDate)
                  : t('subs.selectDate')}
              </Text>
              <Feather
                name={showCalendar ? 'chevron-up' : 'calendar'}
                size={16}
                color='#A3A3A3'
              />
            </Pressable>
            {showCalendar && (
              <View className='mb-5'>
                <BillingDayPicker
                  selectedDate={selectedDate}
                  onSelect={(d) => {
                    setSelectedDate(d);
                    setShowCalendar(false);
                  }}
                  onClear={() => setSelectedDate(null)}
                />
              </View>
            )}
            {!showCalendar && <View className='mb-5' />}

            {/* Sinking fund toggle — only for yearly */}
            {newFreq === 'yearly' && (
              <View className='bg-white rounded-2xl p-4 mb-5'>
                <View className='flex-row items-center justify-between'>
                  <View className='flex-1 mr-3'>
                    <Text className='text-[14px] font-semibold text-black'>
                      {t('subs.saveWithGoal')}
                    </Text>
                    <Text className='text-[12px] text-neutral-400 mt-0.5'>
                      {t('subs.saveWithGoalHint')}
                    </Text>
                  </View>
                  <Switch
                    value={isSinkingFund}
                    onValueChange={setIsSinkingFund}
                    trackColor={{ false: '#E5E5E5', true: '#000000' }}
                    thumbColor='#FFFFFF'
                  />
                </View>

                {/* Goal customisation */}
                {isSinkingFund && (
                  <View className='mt-4 pt-4 border-t border-neutral-100'>
                    <Text className='text-[12px] text-neutral-400 font-medium uppercase tracking-wider mb-3'>
                      {t('subs.goalIcon')}
                    </Text>
                    <View className='flex-row flex-wrap gap-2 mb-4'>
                      {GOAL_ICONS.map((item) => (
                        <Pressable
                          key={item.icon}
                          onPress={() => setGoalIcon(item.icon)}
                          className={`w-11 h-11 rounded-xl items-center justify-center ${
                            goalIcon === item.icon
                              ? 'bg-black'
                              : 'bg-neutral-100'
                          }`}
                        >
                          <Feather
                            name={item.icon}
                            size={18}
                            color={goalIcon === item.icon ? '#fff' : '#000'}
                          />
                        </Pressable>
                      ))}
                    </View>

                    <Text className='text-[12px] text-neutral-400 font-medium uppercase tracking-wider mb-3'>
                      {t('subs.goalColor')}
                    </Text>
                    <View className='flex-row gap-3'>
                      {GOAL_COLORS.map((color) => (
                        <Pressable
                          key={color}
                          onPress={() => setGoalColor(color)}
                          className='w-9 h-9 rounded-full items-center justify-center'
                          style={{
                            backgroundColor: color,
                            borderWidth: goalColor === color ? 2 : 0,
                            borderColor: '#D4D4D4',
                          }}
                        >
                          {goalColor === color && (
                            <Feather name='check' size={14} color='#fff' />
                          )}
                        </Pressable>
                      ))}
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* Monthly equivalent hint for yearly */}
            {newFreq === 'yearly' && newAmount && parseAmount(newAmount) > 0 && (
              <View className='bg-neutral-100 rounded-xl px-4 py-3 mb-5 flex-row items-center gap-2'>
                <Feather name='info' size={13} color='#A3A3A3' />
                <Text className='text-[12px] text-neutral-500'>
                  <Trans
                    i18nKey={isSinkingFund ? 'subs.monthlyEquivalentGoal' : 'subs.monthlyEquivalent'}
                    values={{ amount: formatCurrency(Math.round(parseAmount(newAmount) / 12), currency) }}
                    components={{ b: <Text className='font-semibold' /> }}
                  />
                </Text>
              </View>
            )}

            <Pressable
              onPress={handleAdd}
              disabled={
                !newName.trim() || !newAmount || parseAmount(newAmount) <= 0
              }
              className={`rounded-2xl py-4 items-center ${
                newName.trim() && newAmount && parseAmount(newAmount) > 0
                  ? 'bg-black'
                  : 'bg-neutral-300'
              }`}
            >
              <Text className='text-white text-[15px] font-bold'>
                {newFreq === 'yearly' && isSinkingFund
                  ? t('subs.addAndCreateGoal')
                  : t('common.add')}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </Modal>

      {/* Category picker modal */}
      <Modal
        visible={!!editingCategoryPaymentId}
        animationType='slide'
        presentationStyle='pageSheet'
        onRequestClose={() => setEditingCategoryPaymentId(null)}
      >
        <View className='flex-1 bg-neutral-50'>
          <View className='px-6 pt-5 pb-4 flex-row justify-between items-center border-b border-neutral-100'>
            <View>
              <Text className='text-[18px] font-bold text-black'>
                {t('subs.changeCategory')}
              </Text>
              <Text className='text-[12px] text-neutral-400 mt-0.5'>
                {editingCategoryFor?.name}
              </Text>
            </View>
            <Pressable onPress={() => setEditingCategoryPaymentId(null)}>
              <Feather name='x' size={20} color='#000' />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            <View className='px-6 pt-4'>
              {/* No category option */}
              <Pressable
                onPress={() => {
                  const id = editingCategoryPaymentId;
                  setEditingCategoryPaymentId(null);
                  if (id)
                    void updateCategory({
                      id: id as any,
                      categoryId: undefined,
                    });
                }}
                className='flex-row items-center py-3.5 border-b border-neutral-100'
              >
                <View className='w-8 h-8 rounded-lg bg-neutral-100 items-center justify-center'>
                  <Feather name='slash' size={14} color='#A3A3A3' />
                </View>
                <Text className='flex-1 text-[14px] text-neutral-400 ml-3'>
                  {t('subs.noCategory')}
                </Text>
                {!editingCategoryFor?.categoryId && (
                  <Feather name='check' size={16} color='#000' />
                )}
              </Pressable>

              {/* Expense categories grouped */}
              {Object.entries(
                (categories ?? [])
                  .filter((c) => c.type === 'expense')
                  .reduce(
                    (groups: Record<string, any[]>, cat: any) => {
                      const key = cat.parentCategoryName ?? 'Other';
                      if (!groups[key]) groups[key] = [];
                      groups[key].push(cat);
                      return groups;
                    },
                    {} as Record<string, any[]>
                  )
              ).map(([parent, cats]) => (
                <View key={parent} className='mt-5'>
                  <Text className='text-[11px] font-semibold text-neutral-400 uppercase tracking-wider mb-2 ml-1'>
                    {defaultName(parent)}
                  </Text>
                  <View className='bg-white rounded-2xl px-4'>
                    {(cats as any[]).map((cat, i) => (
                      <Pressable
                        key={cat._id}
                        onPress={() => {
                          const id = editingCategoryPaymentId;
                          setEditingCategoryPaymentId(null);
                          if (id)
                            void updateCategory({
                              id: id as any,
                              categoryId: cat._id,
                            });
                        }}
                        className={`flex-row items-center py-3.5 ${i < (cats as any[]).length - 1 ? 'border-b border-neutral-100' : ''}`}
                      >
                        <View
                          className='w-8 h-8 rounded-lg items-center justify-center'
                          style={{ backgroundColor: `${cat.color}18` }}
                        >
                          <Feather
                            name={cat.icon as any}
                            size={14}
                            color={cat.color}
                          />
                        </View>
                        <Text className='flex-1 text-[14px] font-medium text-black ml-3'>
                          {defaultName(cat.name)}
                        </Text>
                        {editingCategoryFor?.categoryId === cat._id && (
                          <Feather name='check' size={16} color='#000' />
                        )}
                      </Pressable>
                    ))}
                  </View>
                </View>
              ))}
              <View className='h-16' />
            </View>
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}
