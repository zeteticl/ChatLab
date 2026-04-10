<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const emit = defineEmits<{
  openChangelog: []
  openTerms: []
}>()

const { t, locale } = useI18n()

// Footer 链接配置
interface FooterLink {
  id: string
  icon: string
  title: string
  url?: string
  action?: 'changelog' | 'terms'
}

// 默认链接配置（根据语言返回）
function getDefaultLinks(): FooterLink[] {
  return [
    {
      id: 'terms',
      icon: 'i-heroicons-document-text',
      title: t('home.footer.terms'),
      action: 'terms',
    },
    {
      id: 'changelog',
      icon: 'i-heroicons-document-text',
      title: t('home.changelog.title'),
      action: 'changelog',
    },
  ]
}

const footerLinks = ref<FooterLink[]>(getDefaultLinks())

// 处理链接点击
function handleLinkClick(link: FooterLink) {
  if (link.action === 'changelog') {
    emit('openChangelog')
  } else if (link.action === 'terms') {
    emit('openTerms')
  }
}

// 语言切换时重新获取配置
watch(locale, () => {
  footerLinks.value = getDefaultLinks()
})
</script>

<template>
  <div class="absolute bottom-4 left-0 right-0">
    <div class="flex items-center justify-center">
      <template v-for="(link, index) in footerLinks" :key="link.id">
        <!-- 分隔点 -->
        <span v-if="index > 0" class="mx-2 text-gray-300 dark:text-gray-600">·</span>
        <!-- 链接按钮 -->
        <button
          class="text-sm text-gray-500 hover:text-primary transition-colors dark:text-gray-400 dark:hover:text-primary"
          @click="handleLinkClick(link)"
        >
          {{ link.title }}
        </button>
      </template>

    </div>
  </div>
</template>
