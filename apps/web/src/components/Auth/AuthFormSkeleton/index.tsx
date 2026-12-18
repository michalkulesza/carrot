import { useTranslation } from 'react-i18next'
import Skeleton from '../../Skeleton'
import SkeletonText from '../../Skeleton/SkeletonText'
import MailTile from '../MailTile'
import OrDivider from '../OrDivider'
import AuthFieldSkeleton from './AuthFieldSkeleton'
import AuthProgressSkeleton from './AuthProgressSkeleton'
import AuthHeadingSkeleton from './AuthHeadingSkeleton'

const SUBMIT_CLASS = 'h-12.5 w-full rounded-control'

interface AuthFormSkeletonProps {
  pathname: string
}

const VerifyFormSkeleton = () => {
  const { t } = useTranslation()

  return (
    <>
      <AuthProgressSkeleton step={2} />
      <MailTile />
      <div className="flex flex-col gap-1">
        <AuthHeadingSkeleton
          title={t('auth.verifyTitle')}
          subtitle={t('auth.codeSentTo')}
        />
        <SkeletonText className="text-body leading-[1.45]" width="w-3/4" />
      </div>
      <div className="flex flex-col gap-4.5">
        <div className="grid grid-cols-6 gap-2">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <span
              key={index}
              className="block h-14.5 rounded-xl border-[1.5px] border-input-border bg-surface-raised"
            />
          ))}
        </div>
        <Skeleton className={SUBMIT_CLASS} />
      </div>
      <div className="flex items-center justify-between gap-3 text-sm font-semibold text-ink-tertiary">
        <span>{t('auth.checkSpam')}</span>
        <SkeletonText className="text-sm font-extrabold" width="w-20" />
      </div>
    </>
  )
}

const CompleteProfileSkeleton = () => {
  const { t } = useTranslation()

  return (
    <>
      <AuthProgressSkeleton step={3} />
      <AuthHeadingSkeleton
        title={t('auth.completeProfileTitle')}
        subtitle={t('auth.completeProfileSubtitle')}
      />
      <div className="flex flex-col gap-4.5">
        <AuthFieldSkeleton
          label={t('auth.nickname')}
          aside={t('auth.optional')}
          footer={
            <SkeletonText className="text-meta font-semibold" width="w-48" />
          }
        />
        <Skeleton className={SUBMIT_CLASS} />
      </div>
      <SkeletonText
        className="text-xs font-semibold leading-normal"
        width="w-4/5"
      />
    </>
  )
}

const RegisterSkeleton = () => {
  const { t } = useTranslation()

  return (
    <>
      <AuthProgressSkeleton step={1} />
      <AuthHeadingSkeleton
        title={t('auth.createAccount')}
        subtitle={t('auth.signupEmailSubtitle')}
      />
      <div className="flex flex-col gap-4.5">
        <AuthFieldSkeleton label={t('auth.email')} />
        <Skeleton className={SUBMIT_CLASS} />
      </div>
      <OrDivider />
      <Skeleton className="mx-auto h-10 w-full max-w-82 rounded-full" />
    </>
  )
}

const LoginSkeleton = () => {
  const { t } = useTranslation()

  return (
    <>
      <AuthHeadingSkeleton
        title={t('auth.welcomeBack')}
        subtitle={t('auth.codeLoginHint')}
      />
      <div className="flex flex-col gap-4.5">
        <AuthFieldSkeleton label={t('auth.email')} />
        <Skeleton className={SUBMIT_CLASS} />
        <SkeletonText
          className="self-center text-sm font-extrabold"
          width="w-40"
        />
      </div>
      <OrDivider />
      <Skeleton className="mx-auto h-10 w-full max-w-82 rounded-full" />
      <p className="text-center text-sm font-semibold text-ink-secondary">
        {t('auth.noAccount')}{' '}
        <span className="font-extrabold text-action-ink">
          {t('auth.createOne')}
        </span>
      </p>
    </>
  )
}

/** Decorative form placeholder for the auth page being loaded, in the AuthLayout card. */
const AuthFormSkeleton = ({ pathname }: AuthFormSkeletonProps) => {
  switch (pathname) {
    case '/verify':
      return <VerifyFormSkeleton />
    case '/complete-profile':
      return <CompleteProfileSkeleton />
    case '/register':
      return <RegisterSkeleton />
    default:
      return <LoginSkeleton />
  }
}

export default AuthFormSkeleton
