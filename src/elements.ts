
export const art = (name: string) => import.meta.env.BASE_URL + 'art/' + name + '.webp';
type Child = Node | string | number | null | undefined;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: Child[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  for (const child of children) if (child !== null && child !== undefined) element.append(child instanceof Node ? child : String(child));
  return element;
}
export function button(label: string, onClick: () => void, className = 'button', disabled = false): HTMLButtonElement {
  const element = el('button', className, label);
  element.type = 'button';
  element.disabled = disabled;
  element.addEventListener('click', onClick);
  return element;
}
export function picture(filename: string, className: string): HTMLImageElement {
  const image = el('img', className);
  image.src = art(filename);
  image.alt = '';
  image.draggable = false;
  return image;
}
