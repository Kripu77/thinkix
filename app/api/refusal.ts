export type Reason =
  | 'invalid'
  | 'other-site'
  | 'signed-out'
  | 'needs-pro'
  | 'not-found'
  | 'resend'
  | 'other-document'
  | 'deleted'
  | 'too-big'
  | 'full'
  | 'too-many'
  | 'busy'
  | 'needs-login'
  | 'read-only'
  | 'app-down';

const STATUS: Record<Reason, number> = {
  invalid: 400,
  'other-site': 403,
  'signed-out': 401,
  'needs-pro': 403,
  'not-found': 404,
  resend: 409,
  'other-document': 409,
  deleted: 410,
  'too-big': 413,
  full: 413,
  'too-many': 429,
  busy: 503,
  'needs-login': 409,
  'read-only': 403,
  'app-down': 502,
};

export class Refusal extends Error {
  constructor(readonly reason: Reason) {
    super(reason);
  }

  toResponse(): Response {
    return Response.json({ reason: this.reason }, { status: STATUS[this.reason] });
  }
}
