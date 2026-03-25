import { useNavigate } from 'react-router-dom';

export default function CategoryCard({ category }) {
  const navigate = useNavigate();

  return (
    <div
      className="category-card"
      onClick={() => navigate(`/search?category=${category.id}`)}
      style={{ '--card-color': category.color }}
    >
      <style>{`
        .category-card[style*="${category.color}"]::before {
          background: linear-gradient(90deg, ${category.color}, ${category.color}80);
        }
        .category-card[style*="${category.color}"]:hover {
          box-shadow: 0 0 20px ${category.color}25;
        }
      `}</style>
      <span className="category-card-icon">{category.icon}</span>
      <h3 className="category-card-name">{category.name}</h3>
      <p className="category-card-desc">{category.description}</p>
    </div>
  );
}
