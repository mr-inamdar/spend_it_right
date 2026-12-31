export default function GlassCard({ children, className = '', interactive = false }) {
  return (
    <div
      className={`glass-card ${interactive ? 'glass-card-interactive' : ''} ${className}`.trim()}
    >
      {children}
    </div>
  );
}
