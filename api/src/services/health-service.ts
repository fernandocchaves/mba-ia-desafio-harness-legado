export class HealthService {
  constructor(private ping: () => Promise<void>) {}

  async isDatabaseUp() {
    try {
      await this.ping()
      return true
    } catch (err) {
      console.log('health: banco fora', err)
      return false
    }
  }
}
