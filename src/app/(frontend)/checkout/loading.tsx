import { Block, LoadingFrame } from '../loading-parts'

// Form column + order summary column.
export default function Loading() {
  return <LoadingFrame>
    <div className="mx-auto w-full max-w-[1600px] px-5 py-8 sm:px-9 sm:py-12 lg:px-14">
      <Block className="h-10 w-56 rounded-full sm:h-12" />
      <div className="mt-8 grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
        <div className="grid gap-4">
          <Block className="h-6 w-40 rounded-full" />
          <div className="grid gap-4 sm:grid-cols-2"><Block className="h-14 rounded-2xl" /><Block className="h-14 rounded-2xl" /></div>
          <Block className="h-14 rounded-2xl" />
          <Block className="h-14 rounded-2xl" />
          <div className="grid gap-4 sm:grid-cols-3"><Block className="h-14 rounded-2xl" /><Block className="h-14 rounded-2xl" /><Block className="h-14 rounded-2xl" /></div>
          <Block className="mt-4 h-40 rounded-3xl" />
        </div>
        <div className="grid gap-4 lg:rounded-3xl lg:border lg:border-line lg:p-6">
          <Block className="h-6 w-36 rounded-full" />
          {Array.from({ length: 2 }, (_, i) => <div key={i} className="flex gap-3"><Block className="size-20 shrink-0 rounded-2xl" /><div className="grid flex-1 content-center gap-2"><Block className="h-4 w-3/4 rounded-full" /><Block className="h-4 w-1/3 rounded-full" /></div></div>)}
          <Block className="h-4 w-full rounded-full" />
          <Block className="h-4 w-full rounded-full" />
          <Block className="h-14 rounded-full" />
        </div>
      </div>
    </div>
  </LoadingFrame>
}
