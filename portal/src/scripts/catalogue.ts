// Filters for the Library and Services pages. The complete list is in the page, so it stays readable without JavaScript.
// While a filter is active, the lists and counts of the complete catalogue (such as "Filtered Views") are hidden.
export interface Entry {
  // A featured service has two cards and one audit entry: they are one service.
  elements: HTMLElement[]
  text: string
  facets: Record<string, string[]>
}

const article = document.querySelector<HTMLElement>('[data-catalogue]')!
const isServices = article.dataset.catalogue === 'services'
const texts = (root: Element, selector: string) => [...root.querySelectorAll(selector)].map((node) => node.textContent!.trim())

function serviceEntries(): Entry[] {
  const cards = [...article.querySelectorAll<HTMLElement>('.jh-service-card')]
  // The title links to the audit entry of the service, so its address identifies the service.
  const services = Map.groupBy(cards, (card) => card.querySelector('.jh-service-card__title a')!.getAttribute('href')!)
  return [...services].map(([address, [card, ...others]]) => {
    const audit = document.getElementById(address.slice(1))
    const details = audit?.nextElementSibling
    return {
      elements: [card, ...others, audit, details].filter((element) => element instanceof HTMLElement),
      text: card.textContent!.toLowerCase(),
      facets: {
        Role: texts(card, '.jh-service-badge--role'),
        Coverage: texts(card, '.jh-service-badge--coverage'),
        Category: texts(card, '.jh-service-card__subtitle a')
      }
    }
  })
}

function libraryEntries(): Entry[] {
  return [...article.querySelectorAll<HTMLElement>('.sect1 tbody tr')].map((element) => {
    const heading = element.closest('.sect1')!.querySelector('h2')!.textContent!.trim()
    // The inactive libraries have a Language column. The others are under the heading of their technology.
    const inactive = element.children.length === 3
    return {
      elements: [element],
      text: element.textContent!.toLowerCase(),
      facets: { Technology: [inactive ? element.children[1].textContent!.trim() : heading], Activity: [inactive ? 'Inactive' : 'Active'] }
    }
  })
}

const entries = isServices ? serviceEntries() : libraryEntries()

if (entries.length) {
  const form = document.createElement('form')
  form.className = 'catalogue-filters'
  form.setAttribute('role', 'search')
  form.setAttribute('aria-label', isServices ? 'Filter the services' : 'Filter the libraries')

  const field = (label: string, control: HTMLElement) => {
    const wrapper = document.createElement('label')
    wrapper.append(label, control)
    form.append(wrapper)
  }

  const query = Object.assign(document.createElement('input'), { type: 'search' })
  field('Text', query)

  const selects = Object.keys(entries[0].facets).map((facet) => {
    const select = document.createElement('select')
    const values = [...new Set(entries.flatMap((entry) => entry.facets[facet]))].sort((a, b) => a.localeCompare(b))
    select.append(new Option('All', ''), ...values.map((value) => new Option(value, value)))
    field(facet, select)
    return { facet, select }
  })

  const reset = Object.assign(document.createElement('button'), { type: 'reset', textContent: 'Clear' })
  const count = document.createElement('output')
  form.append(reset, count)

  const sections = [...article.querySelectorAll<HTMLElement>('.sect1')].map((element) => {
    const members = entries.filter(({ elements }) => elements.some((entry) => element.contains(entry)))
    return { element, members, badge: element.querySelector('span.jh-service-badge--count') }
  })
  const apply = () => {
    const words = query.value.toLowerCase().split(/\s+/).filter(Boolean)
    const active = words.length > 0 || selects.some(({ select }) => select.value)
    const shown = new Set(entries.filter(({ text, facets }) => words.every((word) => text.includes(word)) &&
      selects.every(({ facet, select }) => !select.value || facets[facet].includes(select.value))))
    for (const entry of entries) for (const element of entry.elements) element.hidden = !shown.has(entry)
    for (const { element, members, badge } of sections) {
      const visible = members.filter((entry) => shown.has(entry)).length
      element.hidden = active && !visible
      if (badge) badge.textContent = `${visible} services`
    }
    const kind = isServices ? 'services' : 'libraries'
    count.textContent = `${shown.size} of ${entries.length} ${kind}${shown.size ? '' : '. Change or clear the filters to see more.'}`
  }

  form.addEventListener('input', apply)
  form.addEventListener('reset', () => setTimeout(apply))
  form.addEventListener('submit', (event) => event.preventDefault())
  apply()

  // A link to an entry or a section must work even when a filter hides it.
  const reveal = (hash: string) => {
    const target = document.getElementById(decodeURIComponent(hash.slice(1)))
    if (!target?.closest('[hidden]')) return
    form.reset()
    setTimeout(() => target.scrollIntoView())
  }
  addEventListener('hashchange', () => reveal(location.hash))
  // A second click on the same link does not change the address.
  document.addEventListener('click', ({ target }) => {
    const link = (target as Element).closest<HTMLAnchorElement>('a[href^="#"]')
    if (link) reveal(link.hash)
  })

  sections.find(({ members }) => members.length)!.element.before(form)
}
