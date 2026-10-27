import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  GROUPS,
  HEADINGS,
  formatPrice,
  DEFAULT_SETTINGS,
  type Group,
  type Settings,
  type PlaylistItem,
} from "../shared/model";
export function FitCanvas({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current!;
    const measure = () => setScale(el.clientWidth / 1920);
    measure();
    const obs = new ResizeObserver(measure);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return (
    <div className="fit-canvas" ref={ref}>
      <div className="canvas-scale" style={{ transform: `scale(${scale})` }}>
        {children}
      </div>
    </div>
  );
}
export function MenuField({
  group,
  item,
  onOverflow,
}: {
  group: Group;
  item?: PlaylistItem;
  onOverflow?: (overflow: boolean) => void;
}) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !onOverflow) return;
    let active = true;
    const measure = () => {
      if (!active) return;
      onOverflow(
        [
          ...el.querySelectorAll<HTMLElement>(
            ".field-title,.field-dishes,.dish-name,.dish-info",
          ),
        ].some(
          (x) =>
            x.scrollHeight > x.clientHeight + 2 ||
            x.scrollWidth > x.clientWidth + 2,
        ),
      );
    };
    measure();
    void document.fonts.ready.then(measure);
    return () => {
      active = false;
    };
  }, [item, onOverflow]);
  return (
    <section
      className={`board-field field-${group}`}
      ref={ref}
      aria-label={HEADINGS[group]}
    >
      <h2 className="field-title">
        {HEADINGS[group]}
        {item ? ` ${formatPrice(item.menu.price)}` : ""}
      </h2>
      <div className="field-dishes">
        {item ? (
          item.dishes.map((d) => (
            <div className="menu-dish" key={d.id}>
              <h3 className="dish-name">{d.name || "Rättens namn"}</h3>
              {d.info ? <p className="dish-info">{d.info}</p> : null}
            </div>
          ))
        ) : (
          <p className="field-empty">Fråga oss gärna om menyn.</p>
        )}
      </div>
      {item && item.pages > 1 ? (
        <span className="page-marker">
          {item.page + 1} / {item.pages}
        </span>
      ) : null}
    </section>
  );
}
function RotatingField({
  group,
  items,
}: {
  group: Group;
  items: PlaylistItem[];
}) {
  const signature = JSON.stringify(items);
  const [position, setPosition] = useState({ signature, index: 0 });
  const index =
    position.signature === signature
      ? position.index % Math.max(1, items.length)
      : 0;
  const item = items[index];
  useEffect(() => {
    if (items.length < 2 || !item) return;
    const timer = setTimeout(
      () => setPosition({ signature, index: (index + 1) % items.length }),
      item.menu.duration * 1000,
    );
    return () => clearTimeout(timer);
  }, [signature, index, item?.menu.duration]);
  return <MenuField group={group} item={item} />;
}
export function MenuBoard({
  items,
  settings = DEFAULT_SETTINGS,
}: {
  items: PlaylistItem[];
  settings?: Settings;
}) {
  const hex = settings.backgroundColor.slice(1);
  const rgb = [0, 2, 4]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const light = rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722 > 0.3;
  return (
    <article
      className={`menu-board ${light ? "board-light" : "board-dark"}`}
      style={{ backgroundColor: settings.backgroundColor }}
    >
      <header className="board-information">{settings.information}</header>
      <div className="board-fields">
        {GROUPS.map((group) => (
          <RotatingField
            key={group}
            group={group}
            items={items.filter((i) => i.menu.group === group)}
          />
        ))}
      </div>
    </article>
  );
}
