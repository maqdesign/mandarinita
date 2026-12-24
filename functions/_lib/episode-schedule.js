// Keep the archival calendar date separate from each optional Santo Domingo time.
const clock = new Intl.DateTimeFormat('en-CA', {
  timeZone:'America/Santo_Domingo', year:'numeric', month:'2-digit', day:'2-digit',
  hour:'2-digit', minute:'2-digit', hourCycle:'h23'
});
export function santoDomingoMinute(now = new Date()) {
  const fields = Object.fromEntries(clock.formatToParts(now).map(({type,value}) => [type,value]));
  return `${fields.year}-${fields.month}-${fields.day}T${fields.hour}:${fields.minute}`;
}
export function validEpisodeTime(value) {
  return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}
export function episodeMoment(date, time) {
  return date ? `${date}T${validEpisodeTime(time) ? time : '00:00'}` : '';
}
export function episodeWindowStatus(record, now = santoDomingoMinute()) {
  const start = episodeMoment(record.publishedAt, record.publishTime);
  const end = episodeMoment(record.unpublishAt, record.unpublishTime);
  if (record.status === 'unpublished' || (end && end <= now)) return 'unpublished';
  if (record.status === 'scheduled' || (record.status === 'published' && record.publishTime)) return start && start <= now ? 'published' : 'scheduled';
  return record.status;
}
export function publicEpisodeAvailable(record, now = santoDomingoMinute()) {
  return record?.complete === true && episodeWindowStatus(record,now) === 'published';
}
export function santoDomingoScheduleISO(date, time) {
  const moment = episodeMoment(date,time);
  return moment ? new Date(moment + ':00-04:00').toISOString() : '';
}
