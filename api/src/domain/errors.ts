// Erro de regra de negócio com status e código do contrato HTTP. Vive no domínio
// para que os serviços possam lançá-lo sem importar src/http (G6).
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message)
  }
}
