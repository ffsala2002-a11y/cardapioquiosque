import { money } from "../utils";

export default function ItemCard({ item, qty, onAdd, onDec }) {
  return (
    <article className={"card" + (item.active ? "" : " off")}>
      <div className="thumb">
        {item.image_url ? (
          <img src={item.image_url} alt={item.name} loading="lazy" />
        ) : (
          <span aria-hidden="true">🍽️</span>
        )}
      </div>
      <div className="info">
        <h3>
          {item.name}
          {item.featured && <span className="tag">Mais pedido</span>}
        </h3>
        {item.description && <p>{item.description}</p>}
        <strong className="price">{money(item.price)}</strong>
      </div>
      {!item.active ? (
        <span className="pill">Indisponível</span>
      ) : qty ? (
        <div className="qty">
          <button onClick={onDec} aria-label="Diminuir">−</button>
          <b>{qty}</b>
          <button onClick={onAdd} aria-label="Aumentar">+</button>
        </div>
      ) : (
        <button className="add" onClick={onAdd}>Adicionar</button>
      )}
    </article>
  );
}
