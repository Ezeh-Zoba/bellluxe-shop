import { Block, LoadingFrame } from './loading-parts'

// Generic storefront loading screen (also covers the catalogue pages under the [...store] catch-all).
export default function Loading() {
  return <LoadingFrame>
    <div className="mx-auto w-full max-w-[1600px] px-5 sm:px-9 lg:px-14">
      <Block className="mt-5 h-[52vh] min-h-72 rounded-3xl" />
      <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => <div key={i}>
          <Block className="aspect-[4/5] w-full" />
          <Block className="mt-3 h-4 w-3/4 rounded-full" />
          <Block className="mt-2 h-4 w-1/3 rounded-full" />
        </div>)}
      </div>
    </div>
  </LoadingFrame>
}
