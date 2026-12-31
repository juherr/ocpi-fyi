// Filters for the Library and Services pages. The complete list is in the page, so it stays readable without JavaScript.
interface Entry {
  element: HTMLElement
  text: string
  facets: Record<string, string[]>
}

const article = document.querySelector<HTMLElement>('[data-catalogue]')!
const isServices = article.dataset.catalogue === 'services'
const texts = (root: Element, selector: string) => [...root.querySelectorAll(selector)].map((node) => node.textContent!.trim())

function serviceEntries(): Entry[] {
  return [...article.querySelectorAll<HTMLElement>('.jh-service-card')].map((element) => ({
    element,
    text: element.textContent!.toLowerCase(),
    facets: {
      Role: texts(element, '.jh-service-badge--role'),
      Coverage: texts(element, '.jh-service-badge--coverage'),
      Category: texts(element, '.jh-service-card__subtitle a')
    }
  }))
}

function libraryEntries(): Entry[] {
  return [...article.querySelectorAll<HTMLElement>('.sect1 tbody tr')].map((element) => {
    const heading = element.closest('.sect1')!.querySelector('h2')!.textContent!.trim()
    // The inactive libraries have a Language column. The others are under the heading of their technology.
    const inactive = element.children.length === 3
    return {
      element,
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

  const sections = [...new Set(entries.map(({ element }) => element.closest<HTMLElement>('.sect1')!))]
  const apply = () => {
    const words = query.value.toLowerCase().split(/\s+/).filter(Boolean)
    let shown = 0
    for (const { element, text, facets } of entries) {
      const visible = words.every((word) => text.includes(word)) &&
        selects.every(({ facet, select }) => !select.value || facets[facet].includes(select.value))
      element.hidden = !visible
      if (visible) shown += 1
    }
    for (const section of sections) section.hidden = entries.every(({ element }) => element.hidden || !section.contains(element))
    count.textContent = `${shown} of ${entries.length} ${isServices ? 'services' : 'libraries'}`
  }

  form.addEventListener('input', apply)
  form.addEventListener('reset', () => setTimeout(apply))
  form.addEventListener('submit', (event) => event.preventDefault())
  apply()

  // A link to an entry or a section must work even when a filter hides it.
  addEventListener('hashchange', () => {
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)))
    if (!target?.closest('[hidden]')) return
    form.reset()
    setTimeout(() => target.scrollIntoView())
  })

  sections[0].before(form)
}
