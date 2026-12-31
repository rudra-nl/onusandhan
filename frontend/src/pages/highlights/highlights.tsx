import { useEffect, useState, type CSSProperties } from 'react'
import './highlights.css'
import { SignedFileViewer } from '../../components/SignedFileViewer'
import { getPublicHighlights } from '../../lib/firebase'
import VintagePhotoImg from '../../../assets/Vintage_Camera_and_Bengali_Photographs-removebg-preview.png'
import OnusandhanImg from '../../../assets/onusandhan.png'
import BuildingImg from '../../../assets/building.png'
import PhotographyImg from '../../../assets/photography-removebg-preview.png'
import DrawingImg from '../../../assets/drawing-removebg-preview.png'
import GeminiArtImg from '../../../assets/Gemini_Generated_Image_5juas5juas5juas5.png'
import LiteratureImg from '../../../assets/literature-removebg-preview.png'
import LogoImg from '../../../assets/logo.png'

interface HighlightEntry {
  id: string | number
  image: string
  fileKey?: string
  contentType?: string
  participantName: string
}

interface ClosedContest {
  id: string | number
  name: string
  date: string
  entries: HighlightEntry[]
}

const closedContests: ClosedContest[] = [
  {
    id: 1,
    name: 'Autumn Reflections',
    date: '01 Oct 2026 – 20 Oct 2026',
    entries: [
      { id: 1, image: VintagePhotoImg, participantName: 'Parvaz Musharraf Hussain' },
      { id: 2, image: OnusandhanImg, participantName: 'Ananya Chatterjee' },
      { id: 3, image: BuildingImg, participantName: 'Sourav Mukherjee' },
      { id: 4, image: PhotographyImg, participantName: 'Rituparna Sen' },
      { id: 5, image: GeminiArtImg, participantName: 'Subhajit Ghosh' },
      { id: 6, image: LogoImg, participantName: 'Moumita Paul' },
    ],
  },
  {
    id: 2,
    name: 'Strokes of Tradition',
    date: '10 Sep 2026 – 30 Sep 2026',
    entries: [
      { id: 7, image: DrawingImg, participantName: 'Debolina Roy' },
      { id: 8, image: GeminiArtImg, participantName: 'Arindam Bose' },
      { id: 9, image: LiteratureImg, participantName: 'Tuhin Dasgupta' },
      { id: 10, image: LogoImg, participantName: 'Sohini Banerjee' },
      { id: 11, image: BuildingImg, participantName: 'Koushik Dutta' },
      { id: 12, image: VintagePhotoImg, participantName: 'Nandini Sarkar' },
    ],
  },
]

function useVisibleCardCount(): number {
  const [visibleCount, setVisibleCount] = useState(() => {
    if (typeof window === 'undefined') return 4
    if (window.innerWidth <= 600) return 1
    if (window.innerWidth <= 1024) return 2
    return 4
  })

  useEffect(() => {
    const update = () => {
      if (window.innerWidth <= 600) setVisibleCount(1)
      else if (window.innerWidth <= 1024) setVisibleCount(2)
      else setVisibleCount(4)
    }
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  return visibleCount
}

function Highlights() {
  const [startIndices, setStartIndices] = useState<Record<string | number, number>>({})
  const [contests, setContests] = useState<ClosedContest[]>(closedContests)
  const visibleCount = useVisibleCardCount()

  useEffect(() => {
    let active = true
    getPublicHighlights()
      .then((records) => {
        if (!active || records.length === 0) return
        const grouped = new Map<string, ClosedContest>()
        for (const item of records) {
          const existing = grouped.get(item.contestId)
          const entry: HighlightEntry = {
            id: item.id,
            image: '',
            fileKey: item.fileKey,
            contentType: item.contentType,
            participantName: item.participantName,
          }
          if (existing) {
            existing.entries.push(entry)
          } else {
            grouped.set(item.contestId, {
              id: item.contestId,
              name: item.contestName,
              date: item.contestDate,
              entries: [entry],
            })
          }
        }
        setContests(Array.from(grouped.values()))
      })
      .catch(() => {
        // fallback to static closedContests if Firestore is unavailable
      })
    return () => {
      active = false
    }
  }, [])

  const handleMove = (contestId: string | number, delta: number, maxStartIndex: number) => {
    setStartIndices((prev) => {
      const current = Math.min(maxStartIndex, prev[contestId] ?? 0)
      const next = Math.min(maxStartIndex, Math.max(0, current + delta))
      return { ...prev, [contestId]: next }
    })
  }

  return (
    <div className='highlights-window'>
      <div className='highlights-banner'>
        <h1><u>Highlights</u></h1>
      </div>

      {contests.map((contest) => {
        const maxStartIndex = Math.max(0, contest.entries.length - visibleCount)
        const startIndex = Math.min(maxStartIndex, startIndices[contest.id] ?? 0)

        return (
          <section className='highlights-section' key={contest.id}>
            <div className='highlights-section-header'>
              <h2 className='highlights-heading'>
                {contest.name} [{contest.date}]
              </h2>
              <span className='highlights-count'>
                Showing {startIndex + 1}–{Math.min(contest.entries.length, startIndex + visibleCount)}{' '}
                of {contest.entries.length}
              </span>
            </div>

            <div className='highlights-carousel'>
              <button
                type='button'
                className='highlights-nav-btn'
                aria-label={`Previous entries for ${contest.name}`}
                disabled={startIndex === 0}
                onClick={() => handleMove(contest.id, -1, maxStartIndex)}
              >
                &lt;
              </button>

              <div className='highlights-slider-viewport'>
                <div
                  className='highlights-slider-track'
                  style={{ '--slide-index': startIndex } as CSSProperties}
                >
                  {contest.entries.map((entry) => (
                    <div className='highlight-card' key={entry.id}>
                      <div className='highlight-card-image'>
                        {entry.fileKey ? (
                          <SignedFileViewer
                            fileKey={entry.fileKey}
                            contentType={entry.contentType}
                            fileName={`${entry.participantName} submission`}
                          />
                        ) : (
                          <img src={entry.image} alt={`${entry.participantName} submission`} />
                        )}
                      </div>
                      <div className='highlight-card-body'>
                        <p className='highlight-participant'>{entry.participantName}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type='button'
                className='highlights-nav-btn'
                aria-label={`Next entries for ${contest.name}`}
                disabled={startIndex >= maxStartIndex}
                onClick={() => handleMove(contest.id, 1, maxStartIndex)}
              >
                &gt;
              </button>
            </div>
          </section>
        )
      })}
    </div>
  )
}

export default Highlights
