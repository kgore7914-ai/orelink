'use client'
import Seal from './Seal.jsx'
// Member badge: OreLink verified (seal) / Under review / Member.
export default function Badge({ status, long }) {
  if (status === 'verified') return <span className="tag sealtag"><Seal z={16} />{long ? 'OreLink verified' : 'Verified'}</span>
  return <span className={'tag ' + (status === 'pending' ? 'p' : '')}>{status === 'pending' ? 'Under review' : 'Member'}</span>
}
