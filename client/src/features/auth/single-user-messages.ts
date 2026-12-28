import { i18n } from '@/i18n'

/** Sahife's own wording. The locale files follow upstream and Crowdin, so it stays out of them. */
const MESSAGES = {
  tr: {
    localOnly: 'Sahife parolasız kurulu, bu yüzden yalnız kurulu olduğu bilgisayarda localhost adresinden açılır.',
    passwordOnServer: 'Parola sunucudaki .env dosyasında durur ve oradan değiştirilir.',
  },
  en: {
    localOnly: 'Sahife is set up without a password, so it opens only on the computer it runs on, at its localhost address.',
    passwordOnServer: 'The password is kept in the .env file on the server and is changed there.',
  },
} as const

export function singleUserMessage(key: keyof (typeof MESSAGES)['en']): string {
  return (String(i18n.global.locale.value) === 'tr' ? MESSAGES.tr : MESSAGES.en)[key]
}
