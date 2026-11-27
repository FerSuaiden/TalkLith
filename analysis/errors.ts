/** Only these explicitly written messages may be returned to the recording owner. */
export class RecordingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RecordingError';
  }
}
