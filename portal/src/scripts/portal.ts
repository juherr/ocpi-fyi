interface PagefindUI {
  triggerFilters(filters: Record<string, string[]>): void
}

const sidebarToggle = document.querySelector<HTMLButtonElement>('.sidebar-toggle')!
document.documentElement.classList.add('js')
sidebarToggle.addEventListener('click', () => {
  const open = sidebarToggle.getAttribute('aria-expanded') !== 'true'
  sidebarToggle.setAttribute('aria-expanded', String(open))
})

const menus = [...document.querySelectorAll<HTMLDetailsElement>('details.menu')]
document.addEventListener('click', ({ target }) => {
  for (const menu of menus) if (!menu.contains(target as Node)) menu.open = false
})
document.addEventListener('keydown', ({ key }) => {
  if (key !== 'Escape') return
  for (const menu of menus.filter(({ open }) => open)) {
    menu.open = false
    menu.querySelector('summary')!.focus()
  }
})

if (document.querySelector('[data-catalogue]')) import('./catalogue')
// Without the script, the page keeps the source of its diagrams.
if (document.querySelector('pre.mermaid')) import('./diagrams').catch(() => {})

const dialog = document.querySelector<HTMLDialogElement>('.search-dialog')!
const openButton = document.querySelector<HTMLButtonElement>('.search-open')!
const versionSelect = document.querySelector<HTMLSelectElement>('#search-version')!
let search: Promise<PagefindUI> | undefined

function load(element: HTMLScriptElement | HTMLLinkElement) {
  return new Promise((resolve, reject) => {
    element.addEventListener('load', resolve)
    element.addEventListener('error', reject)
    document.head.append(element)
  })
}

// Pagefind is written after the build of the pages, so it is loaded at its public address when a reader searches.
async function createSearch(): Promise<PagefindUI> {
  await Promise.all([
    load(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/pagefind/pagefind-ui.css' })),
    load(Object.assign(document.createElement('script'), { src: '/pagefind/pagefind-ui.js' }))
  ])
  // A first attempt that failed left its message there.
  document.querySelector('#search')!.textContent = ''
  const { PagefindUI } = window as unknown as { PagefindUI: new (options: object) => PagefindUI }
  return new PagefindUI({
    element: '#search',
    showSubResults: true,
    showImages: false,
    resetStyles: false,
    translations: { placeholder: 'Search the docs' },
    processResult(result: { url: string, meta: Record<string, string> }) {
      const version = result.url.match(/\/ocpi\/([^/]+)\//)?.[1]
      const title = result.meta.title.replace(/ :: OCPI\.fyi$/, '')
      if (version && !title.startsWith(version)) result.meta.title = `${version} · ${title}`
      return result
    }
  })
}

async function applyVersion() {
  (await search)?.triggerFilters(versionSelect.value ? { Version: [versionSelect.value] } : {})
}

async function openSearch() {
  if (!dialog.open) dialog.showModal()
  try {
    if (!search) {
      search = createSearch()
      await applyVersion()
    }
    await search
    document.querySelector<HTMLInputElement>('#search input')?.focus()
  } catch {
    search = undefined
    document.querySelector('#search')!.textContent = 'The search is not available. Run npm run build:portal to build its index.'
  }
}

openButton.hidden = false
openButton.addEventListener('click', openSearch)
versionSelect.addEventListener('change', applyVersion)
document.querySelector('.search-close')!.addEventListener('click', () => dialog.close())
dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close() })
document.addEventListener('keydown', (event) => {
  const typing = (event.target as HTMLElement).closest('input, select, textarea')
  if ((event.key === '/' && !typing) || (event.key === 'k' && (event.metaKey || event.ctrlKey))) {
    event.preventDefault()
    openSearch()
  }
})
