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
  az: {
    localOnly: 'Sahife şifrəsiz quraşdırılıb, buna görə yalnız quraşdırıldığı kompüterdə localhost ünvanından açılır.',
    passwordOnServer: 'Şifrə serverdəki .env faylında saxlanılır və oradan dəyişdirilir.',
  },
  kk: {
    localOnly: 'Sahife құпиясөзсіз орнатылған, сондықтан ол тек орнатылған компьютерде localhost мекенжайынан ашылады.',
    passwordOnServer: 'Құпиясөз сервердегі .env файлында сақталады және сол жерден өзгертіледі.',
  },
  tk: {
    localOnly: 'Sahife açar sözsüz gurlan, şonuň üçin diňe gurlan kompýuterinde localhost salgysyndan açylýar.',
    passwordOnServer: 'Açar söz serwerdäki .env faýlynda saklanýar we şol ýerden üýtgedilýär.',
  },
  uz: {
    localOnly: 'Sahife parolsiz o‘rnatilgan, shuning uchun u faqat o‘rnatilgan kompyuterda localhost manzilidan ochiladi.',
    passwordOnServer: 'Parol serverdagi .env faylida saqlanadi va o‘sha yerdan o‘zgartiriladi.',
  },
} as const

export function singleUserMessage(key: keyof (typeof MESSAGES)['en']): string {
  const locale = String(i18n.global.locale.value)
  return (locale in MESSAGES ? MESSAGES[locale as keyof typeof MESSAGES] : MESSAGES.en)[key]
}
