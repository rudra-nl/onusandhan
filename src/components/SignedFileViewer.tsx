import { useEffect, useState } from 'react'
import { getSignedFileUrl } from '../lib/storageApi'

interface SignedFileViewerProps {
  fileKey: string
  contentType?: string
  fileName?: string
  className?: string
}

interface SignedUrlState {
  fileKey: string
  url: string | null
  error: string | null
}

export function SignedFileViewer({
  fileKey,
  contentType,
  fileName,
  className,
}: SignedFileViewerProps) {
  const [state, setState] = useState<SignedUrlState | null>(null)

  useEffect(() => {
    let active = true

    getSignedFileUrl(fileKey)
      .then((url) => {
        if (active) {
          setState({ fileKey, url, error: null })
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setState({
            fileKey,
            url: null,
            error: err instanceof Error ? err.message : 'Unable to load file.',
          })
        }
      })

    return () => {
      active = false
    }
  }, [fileKey])

  const activeState = state?.fileKey === fileKey ? state : null

  if (activeState?.error) {
    return <p className={className}>Unable to preview file: {activeState.error}</p>
  }

  if (!activeState?.url) {
    return <p className={className}>Loading secure preview...</p>
  }

  const isPdf =
    contentType === 'application/pdf' || fileKey.toLowerCase().endsWith('.pdf')

  if (isPdf) {
    return (
      <div className={className}>
        <iframe
          src={activeState.url}
          title={fileName || 'PDF Preview'}
          style={{ width: '100%', height: '360px', border: 'none', borderRadius: '8px' }}
        />
        <p style={{ marginTop: '8px' }}>
          <a href={activeState.url} target='_blank' rel='noopener noreferrer'>
            Open PDF ({fileName || 'document.pdf'})
          </a>
        </p>
      </div>
    )
  }

  return (
    <img
      src={activeState.url}
      alt={fileName || 'Uploaded submission'}
      className={className}
    />
  )
}
