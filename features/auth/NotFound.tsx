import { tr } from '../../lib/i18n/t'
import { Compass } from 'lucide-react'
import { useNavigate } from '../../lib/router'
import { Button, Card, EmptyState, PageTitle } from '../../components/ui'

export function NotFound({ title, body }: { title?: string; body?: string }) {
  const navigate = useNavigate()
  return (
    <Card className="mx-auto mt-10 max-w-lg">
      <PageTitle title={title ?? tr('Page not found')} />
      <EmptyState icon={Compass} title={title ?? tr('Page not found')} body={body ?? tr('The page or record you are looking for does not exist or was removed.')} action={<Button onClick={() => navigate('/')}>{tr('Back to overview')}</Button>} />
    </Card>
  )
}
