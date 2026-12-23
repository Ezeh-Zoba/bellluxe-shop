import { Block, LoadingFrame } from '../loading-parts'

// Same grid and paddings as AccountShell: sidebar + content cards.
export default function Loading() {
  return <LoadingFrame>
    <div className="mx-auto w-full max-w-[1300px] px-4 py-5 sm:px-8 sm:py-10 lg:px-12 lg:pr-[136px] 2xl:pr-12">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-8">
        <div className="min-w-0 lg:rounded-3xl lg:border lg:border-line lg:p-5">
          <div className="flex items-center gap-3 lg:flex-col lg:items-start lg:gap-4">
            <Block className="size-12 rounded-full lg:size-16" />
            <div className="min-w-0 flex-1 lg:w-full"><Block className="h-5 w-40 rounded-full" /><Block className="mt-2 h-4 w-52 max-w-full rounded-full" /></div>
          </div>
          <div className="mt-4 flex gap-2 overflow-hidden lg:grid lg:gap-2">
            {Array.from({ length: 6 }, (_, i) => <Block key={i} className="h-11 w-28 shrink-0 rounded-2xl lg:w-full" />)}
          </div>
        </div>
        <div className="min-w-0">
          <div className="grid grid-cols-3 gap-3">{Array.from({ length: 3 }, (_, i) => <Block key={i} className="h-20 rounded-2xl sm:rounded-3xl" />)}</div>
          <Block className="mt-5 h-64 rounded-3xl" />
          <Block className="mt-5 h-40 rounded-3xl" />
        </div>
      </div>
    </div>
  </LoadingFrame>
}
