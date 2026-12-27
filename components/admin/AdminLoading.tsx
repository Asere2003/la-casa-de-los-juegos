type LoadingVariant = 'cards' | 'table' | 'form' | 'detail' | 'gallery'

interface Props {
  variant: LoadingVariant
  label: string
  showHeading?: boolean
}

const block = 'rounded-sm bg-[#004317]/10 motion-safe:animate-pulse'

export default function AdminLoading({ variant, label, showHeading = true }: Props) {
  return (
    <div role="status" aria-label={label} aria-busy="true" className="min-h-[28rem]">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true">
        {showHeading && <div className="mb-8 space-y-3">
          <div className={`${block} h-3 w-36`} />
          <div className={`${block} h-9 w-64 max-w-full`} />
        </div>}

        {variant === 'cards' && <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {Array.from({ length: 6 }, (_, index) => <div key={index} className="border border-[#004317]/20 rounded p-6 bg-white min-h-44 space-y-4">
            <div className={`${block} h-10 w-10`} /><div className={`${block} h-6 w-36`} /><div className={`${block} h-4 w-48 max-w-full`} />
          </div>)}
        </div>}

        {variant === 'table' && <>
          <div className="flex flex-wrap gap-3 mb-6"><div className={`${block} h-10 flex-1 min-w-48`} /><div className={`${block} h-10 w-44`} /></div>
          <div className="bg-white border border-[#004317]/15 rounded p-5 space-y-5">
            <div className={`${block} h-4 w-full`} />
            {Array.from({ length: 6 }, (_, index) => <div key={index} className="flex gap-4 border-t border-[#2c1810]/10 pt-4">
              <div className={`${block} h-10 w-12 shrink-0`} /><div className={`${block} h-4 flex-1 mt-3`} /><div className={`${block} h-4 w-20 mt-3 hidden sm:block`} />
            </div>)}
          </div>
        </>}

        {variant === 'form' && <div className="max-w-4xl space-y-8">
          {[0, 1, 2].map(section => <div key={section} className="border border-[#004317]/15 rounded bg-white p-6 space-y-5">
            <div className={`${block} h-5 w-44`} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{[0, 1, 2, 3].map(field => <div key={field} className="space-y-2">
              <div className={`${block} h-3 w-24`} /><div className={`${block} h-10 w-full`} />
            </div>)}</div>
          </div>)}
        </div>}

        {variant === 'detail' && <div className="max-w-4xl space-y-6">
          {[0, 1, 2].map(index => <div key={index} className="border border-[#004317]/15 rounded bg-white p-6 space-y-4 min-h-36">
            <div className={`${block} h-4 w-36`} /><div className={`${block} h-5 w-52 max-w-full`} /><div className={`${block} h-4 w-3/4`} />
          </div>)}
        </div>}

        {variant === 'gallery' && <>
          <div className="flex gap-2 mb-6">{[0, 1, 2, 3].map(index => <div key={index} className={`${block} h-9 w-24`} />)}</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">{Array.from({ length: 6 }, (_, index) => <div key={index} className="border border-[#c0c9bc]/40 bg-white p-3 space-y-3">
            <div className={`${block} aspect-[4/3] w-full`} /><div className={`${block} h-4 w-2/3`} /><div className={`${block} h-8 w-full`} />
          </div>)}</div>
        </>}
      </div>
    </div>
  )
}
