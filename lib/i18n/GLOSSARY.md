# Spendler localization glossary & style guide

How translations are kept consistent (the same method localization teams use:
a termbase + style guide, Apple's own platform wording, pseudo-localization,
then in-app review). Update this file whenever a key term changes, and use it
for App Store texts, the website and support emails too.

## Style per language

| | German (de) | Japanese (ja) | French (fr) |
| --- | --- | --- | --- |
| Address | **du** (informal, like Apple, N26, Finanzguru) | **です・ます** (polite, never casual だ・である) | **vous** (formal, standard for finance apps) |
| Buttons | Infinitive, Title case not used: „Speichern“, „Budget hinzufügen“ | Short noun/verb: 「保存」「予算を追加」 | Infinitive, sentence case: « Enregistrer », « Ajouter un budget » |
| Headings | Sentence case except nouns (German rule) | No spaces, no trailing 。 | Sentence case only (« Budget mensuel », not « Budget Mensuel ») |
| Quotes | „…“ | 「…」 | « … » (with narrow no-break spaces) |
| Space before ? ! : | none | none (full-width ！？ allowed) | yes: narrow no-break space (U+202F) before ? ! : ; |
| Ellipsis | … | … | … |
| Numbers / money | 1.234,50 € (symbol after, with space) | ¥1,235 / 1,235円 (no decimals for yen) | 1 234,50 € |
| Dates | 15. Feb. 2026 (from iOS) | 2026年2月15日 (from iOS) | 15 févr. 2026 (from iOS) |
| Emoji | keep as in English | keep | keep |

Numbers, dates, month and weekday names are never translated by hand: the app
formats them with the phone's Intl data (`lib/utils/date.ts`,
`lib/utils/currency.ts`).

## Do not translate

Spendler, Spendler Pro, Penny (the assistant's name), Apple, Google, App Store,
Netflix, Spotify, YouTube Premium, Apple Pay, iPhone.

## Apple's platform terms (match iOS exactly)

| English | German | Japanese | French |
| --- | --- | --- | --- |
| Settings (iOS app) | Einstellungen | 設定 | Réglages |
| Subscriptions (Apple) | Abonnements | サブスクリプション | Abonnements |
| Restore Purchases | Käufe wiederherstellen | 購入を復元 | Restaurer les achats |
| Apple ID / Apple Account | Apple Account | Apple Account | compte Apple |
| Sign in with Apple | Mit Apple anmelden | Appleでサインイン | Se connecter avec Apple |
| Notifications | Mitteilungen | 通知 | Notifications |
| Cancel | Abbrechen | キャンセル | Annuler |
| Delete | Löschen | 削除 | Supprimer |
| Done | Fertig | 完了 | OK |
| Edit | Bearbeiten | 編集 | Modifier |

## Spendler terms

| English | German | Japanese | French | Note |
| --- | --- | --- | --- | --- |
| transaction | Buchung | 取引 | opération | de: not „Transaktion“ (sounds technical) |
| expense | Ausgabe | 支出 | dépense | |
| income | Einnahme | 収入 | revenu | |
| balance | Kontostand | 残高 | solde | |
| budget | Budget | 予算 | budget | |
| monthly budget | Monatsbudget | 月の予算 | budget mensuel | |
| category | Kategorie | カテゴリ | catégorie | |
| category group (parent) | Kategoriegruppe | カテゴリグループ | groupe de catégories | |
| savings goal | Sparziel | 貯金目標 | objectif d'épargne | |
| sinking fund | Rücklage | 積立 | provision | |
| subscription (recurring payment) | Abo | サブスク | abonnement | the user's bills, not Spendler Pro |
| account (money) | Konto | 口座 | compte | |
| account (Spendler login) | Account | アカウント | compte | |
| smart rule | Smart-Regel | スマートルール | règle intelligente | |
| bookmark | Lesezeichen | ブックマーク | favori | |
| receipt | Kassenbon | レシート | ticket de caisse | |
| scan (receipt) | scannen | 読み取る | scanner | |
| report | Bericht | レポート | rapport | |
| lent / borrowed | verliehen / geliehen | 貸した / 借りた | prêté / emprunté | |
| settled | beglichen | 精算済み | réglé | |
| People & Debts | Personen & Schulden | 貸し借り | Prêts et dettes | |
| Plans & Pricing | Pläne & Preise | プランと料金 | Formules et tarifs | |

## Workflow for new strings

1. Add the English text to `locales/en.json` (keys grouped by screen).
2. Add de/ja/fr using this glossary. Keep `{{placeholders}}` and `<b>…</b>`
   tags exactly; for plurals add `_one`/`_other` (Japanese needs only `_other`).
3. Run the key check (`node scripts/check-i18n.js`): it fails on missing keys,
   broken placeholders and German strings much longer than English.
4. In a dev build, pick **Settings → Language → Pseudo-locale (dev)** to find
   cut-off labels and any text that is still hardcoded (it won't be accented).
