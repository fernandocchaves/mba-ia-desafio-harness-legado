type Counter = (field: 'status' | 'category' | 'priority') => Promise<{ key: string | null; count: number }[]>

function fill(base: Record<string, number>, rows: { key: string | null; count: number }[]) {
  const result = { ...base }
  for (const row of rows) result[row.key || 'untriaged'] = row.count
  return result
}

export class StatsService {
  constructor(private countBy: Counter) {}

  async summary() {
    const [statusRows, categoryRows, priorityRows] = await Promise.all([
      this.countBy('status'),
      this.countBy('category'),
      this.countBy('priority'),
    ])
    return {
      byStatus: fill({ open: 0, in_progress: 0, resolved: 0 }, statusRows),
      byCategory: fill({ billing: 0, technical: 0, account: 0, other: 0, untriaged: 0 }, categoryRows),
      byPriority: fill({ low: 0, medium: 0, high: 0, urgent: 0, untriaged: 0 }, priorityRows),
    }
  }
}
