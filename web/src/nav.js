import { sortKey } from './period.js'
export const go = path => { location.hash = path }
export const sortArts = (list, dir = 'desc') => [...list].sort((a, b) => dir === 'desc' ? sortKey(b.period) - sortKey(a.period) : sortKey(a.period) - sortKey(b.period))
