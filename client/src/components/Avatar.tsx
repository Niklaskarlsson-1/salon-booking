const COLORS = ['#2f5d50', '#8a5a44', '#5b6b8c', '#7a6a2f', '#6b4f7a'];

/** Initialer i en färgad cirkel. Färgen bestäms av namnet, så samma person får alltid samma färg. */
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const hash = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  return (
    <span
      className="avatar"
      aria-hidden
      style={{ width: size, height: size, fontSize: size * 0.38, background: COLORS[hash % COLORS.length] }}
    >
      {initials}
    </span>
  );
}
