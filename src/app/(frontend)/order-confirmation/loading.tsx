import { Spinner } from '@/components/spinner'
import { Block, LoadingFrame } from '../loading-parts'

export default function Loading() {
  return <LoadingFrame>
    <div className="mx-auto w-full max-w-[1600px] px-5 py-16 sm:px-9 lg:px-14">
      <div className="max-w-xl">
        <p className="flex items-center gap-3 text-sm text-muted"><Spinner className="size-5" />Confirming your order…</p>
        <Block className="mt-5 h-12 w-full max-w-md rounded-full" />
        <Block className="mt-5 h-4 w-full rounded-full" />
        <Block className="mt-2 h-4 w-2/3 rounded-full" />
      </div>
      <Block className="mt-10 h-56 max-w-3xl rounded-3xl" />
    </div>
  </LoadingFrame>
}
