import { Block, LoadingFrame } from '../loading-parts'

// Heading + small lookup form, with the preview panel beside it on large screens.
export default function Loading() {
  return <LoadingFrame>
    <div className="mx-auto w-full max-w-[1200px] px-4 py-10 sm:px-9 sm:py-16">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start lg:gap-14">
        <div className="min-w-0">
          <Block className="h-4 w-28 rounded-full" />
          <Block className="mt-4 h-12 w-72 max-w-full rounded-full" />
          <Block className="mt-5 h-4 w-full max-w-lg rounded-full" />
          <Block className="mt-2 h-4 w-2/3 max-w-lg rounded-full" />
          <div className="mt-8 grid gap-4 rounded-2xl border border-line p-5 sm:p-8">
            <Block className="h-14 rounded-2xl" />
            <Block className="h-14 rounded-2xl" />
            <Block className="h-12 w-40 rounded-full" />
          </div>
        </div>
        <Block className="hidden h-96 rounded-3xl lg:block" />
      </div>
    </div>
  </LoadingFrame>
}
