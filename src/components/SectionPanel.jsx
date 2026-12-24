// Sección de página en su propia tarjeta: título, descripción, acción y contenido.
import React from 'react';

export default function SectionPanel({ title, description, action, children }) {
  return (
    <section className="section section-panel">
      <div className="section-heading">
        <div>
          <h2 className="section-title">{title}</h2>
          {description && <div className="section-description">{description}</div>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
