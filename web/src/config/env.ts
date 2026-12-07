// Único lugar do front que lê import.meta.env (G5). scripts/up.sh define VITE_API_URL
// com a porta da API desta cópia; o padrão só vale para quem sobe o Vite na mão.
export const API_URL: string = import.meta.env.VITE_API_URL || 'http://localhost:4000'
