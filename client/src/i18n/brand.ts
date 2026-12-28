import { APP_NAME, UPSTREAM_NAME } from '@/lib/brand'

type MessageTree = { [key: string]: string | MessageTree }

/**
 * Messages that really mean BookOrbit: legal notices, its mobile apps, its KOReader plugin and its own
 * support links. A key covers everything below it.
 */
const UPSTREAM_MESSAGES = [
  'audioPlayer.handoff.inApp',
  'book.detail.storyGuide.cardBody',
  'book.detail.storyGuide.cardSummary',
  'book.detail.storyGuide.howItWorks.intro',
  'book.detail.storyGuide.import.addedFacts',
  'book.detail.storyGuide.memberBuildingHint',
  'book.detail.storyGuide.readyInApps',
  'components.appHeader.githubStar',
  'components.legalNotices.contributors',
  'components.legalNotices.copyright',
  'components.legalNotices.description',
  'components.legalNotices.licenseSummary',
  'components.legalNotices.originalDevelopment',
  'components.legalNotices.poweredBy',
  'components.sidebar.support',
  'components.sidebar.supportAria',
  'settings.admin.ai.mobileAppsSubtitle',
  'settings.reader.koreader.fileNaming.accountDescription',
  'settings.reader.koreader.latestPluginNote',
  'settings.reader.koreader.noDevicesSyncedHint',
  'settings.reader.koreader.notConfiguredHint',
  'settings.reader.koreader.pluginGuideTitle',
  'settings.reader.koreader.preconfiguredPlugin',
  'settings.reader.koreader.renameDevice.description',
  'settings.reader.koreader.setupStepsHint',
  'settings.reader.koreader.syncUrlHint',
]

const upstreamMessages = new Set(UPSTREAM_MESSAGES)

function brandTree(tree: MessageTree, prefix: string): MessageTree {
  return Object.fromEntries(
    Object.entries(tree).map(([key, value]) => {
      const path = `${prefix}${key}`
      if (upstreamMessages.has(path)) return [key, value]
      return [key, typeof value === 'string' ? value.replaceAll(UPSTREAM_NAME, APP_NAME) : brandTree(value, `${path}.`)]
    }),
  )
}

/**
 * Puts Sahife's name into a catalog as it loads. The locale files stay exactly as upstream and Crowdin
 * write them, so updates merge cleanly and new messages are covered in every language.
 */
export function brandMessages<T extends object>(messages: T): T {
  return brandTree(messages as MessageTree, '') as T
}
