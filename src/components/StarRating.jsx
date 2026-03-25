import { useState } from 'react';

export default function StarRating({ rating = 0, onRate, readonly = false, size = '1.2rem' }) {
  const [hovered, setHovered] = useState(0);

  return (
    <div className={`star-rating ${readonly ? 'readonly' : ''}`}>
      {[1, 2, 3, 4, 5].map(star => (
        <span
          key={star}
          className={`star ${star <= (hovered || rating) ? 'filled' : ''}`}
          style={{ fontSize: size }}
          onClick={() => !readonly && onRate && onRate(star)}
          onMouseEnter={() => !readonly && setHovered(star)}
          onMouseLeave={() => !readonly && setHovered(0)}
        >
          ★
        </span>
      ))}
    </div>
  );
}
