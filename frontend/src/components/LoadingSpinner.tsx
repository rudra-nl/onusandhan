import './LoadingSpinner.css'

interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg'
  label?: string
  fullHeight?: boolean
}

export function LoadingSpinner({
  size = 'md',
  label,
  fullHeight = false,
}: LoadingSpinnerProps) {
  return (
    <div
      className={fullHeight ? 'loading-spinner-wrap full-height' : 'loading-spinner-wrap'}
      role='status'
      aria-live='polite'
      aria-label={label || 'Loading'}
    >
      <span className={`loading-spinner-ring ${size}`} aria-hidden='true' />
      {label && <p className='loading-spinner-label'>{label}</p>}
    </div>
  )
}
