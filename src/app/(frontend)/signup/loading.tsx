import { Block, LoadingFrame } from '../loading-parts'

// Same two-column frame as AuthFrame: heading on the left, form card on the right.
export default function Loading() {
  return <LoadingFrame>
    <div className="mx-auto w-full max-w-[1200px] px-4 py-8 sm:px-9 sm:py-16">
      <div className="grid gap-6 md:grid-cols-2 md:gap-12">
        <div className="min-w-0">
          <Block className="h-4 w-32 rounded-full" />
          <Block className="mt-4 h-12 w-56 rounded-full" />
          <Block className="mt-4 h-4 w-full max-w-md rounded-full" />
          <Block className="mt-2 h-4 w-1/2 max-w-md rounded-full" />
        </div>
        <div className="grid min-w-0 content-start gap-4 rounded-2xl border border-line p-5 sm:p-8">
          <Block className="h-14 rounded-2xl" />
          <Block className="h-14 rounded-2xl" />
          <Block className="h-12 rounded-full" />
        </div>
      </div>
    </div>
  </LoadingFrame>
}
