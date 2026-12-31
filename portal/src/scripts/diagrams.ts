// Replaces the Mermaid sources by their diagrams. A source that Mermaid refuses stays in the page as text.
import mermaid from 'mermaid'

mermaid.initialize({ startOnLoad: false, suppressErrorRendering: true, theme: 'neutral' })

for (const [index, element] of document.querySelectorAll<HTMLElement>('pre.mermaid').entries()) {
  try {
    const { svg } = await mermaid.render(`diagram-${index + 1}`, element.textContent!)
    element.innerHTML = svg
  } catch (error) {
    console.warn('The diagram is shown as text.', error)
  }
}
