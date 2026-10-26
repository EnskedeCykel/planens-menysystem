import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { formatPrice, type Menu } from "../shared/model";
export function FitCanvas({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current!;
    const obs = new ResizeObserver(() => setScale(el.clientWidth / 1920));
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
export function MenuCanvas({
  menu,
  dishes,
  page = 0,
  pages = 1,
  onOverflow,
}: {
  menu: Menu;
  dishes: Menu["dishes"];
  page?: number;
  pages?: number;
  onOverflow?: (overflow: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !onOverflow) return;
    const measure = () =>
      onOverflow(
        el.scrollHeight > el.clientHeight + 2 ||
          (() => {
            const title = el.closest("article")?.querySelector("h1");
            return !!title && title.scrollWidth > title.clientWidth + 2;
          })() ||
          [...el.querySelectorAll<HTMLElement>(".dish-name,.dish-info")].some(
            (d) => d.scrollWidth > d.clientWidth + 2,
          ),
      );
    measure();
    void document.fonts.ready.then(measure);
    const obs = new ResizeObserver(measure);
    obs.observe(el);
    return () => obs.disconnect();
  }, [dishes, menu.title, onOverflow]);
  return (
    <article
      className={"menu-canvas " + (menu.media ? "custom-bg" : "")}
      style={
        menu.media
          ? {
              backgroundImage: `linear-gradient(rgba(252,248,238,.9),rgba(252,248,238,.9)),url("/media/${menu.media}")`,
            }
          : undefined
      }
    >
      <div className="menu-frame" />
      <header className="menu-heading">
        <span className="menu-brand">PLANENS</span>
        <span className="menu-eyebrow">RESTAURANG & MÖTESPLATS</span>
        <h1>{menu.title || "Din menyrubrik"}</h1>
        <span className="menu-rule" />
      </header>
      <div className="menu-dishes" ref={ref}>
        {dishes.length ? (
          dishes.map((d) => (
            <section className="menu-dish" key={d.id}>
              <div className="dish-top">
                <h2 className="dish-name">{d.name || "Rättens namn"}</h2>
                <span className="dish-dots" />
                <strong>{formatPrice(d.price)}</strong>
              </div>
              {d.info ? <p className="dish-info">{d.info}</p> : null}
            </section>
          ))
        ) : (
          <p className="menu-placeholder">
            Lägg till din första rätt för att börja.
          </p>
        )}
      </div>
      <footer className="menu-footer">
        <span>Välkommen till bords.</span>
        <span>
          {pages > 1 ? `${page + 1} / ${pages}` : "PLANENS RESTAURANG"}
        </span>
      </footer>
    </article>
  );
}
