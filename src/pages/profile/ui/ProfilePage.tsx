import { profile } from '../../../shared/api/platform'
import { useResource } from '../../../shared/api/useResource'
import { Details, PageTitle, Panel, ResourceStatus } from '../../../shared/ui/ResourceView'
import { formatDate, statusLabel } from '../../../shared/ui/resource'

export function ProfilePage() {
  const resource = useResource('profile', 0, profile)
  const user = resource.data

  return (
    <>
      <PageTitle title="Профиль" />
      <ResourceStatus resource={resource} />
      {user && (
        <Panel title={user.displayName}>
          <Details rows={[
            ['Электронная почта', user.email], ['Роли', user.roles.map(statusLabel).join(', ')],
            ['Дата регистрации', formatDate(user.createdAt)], ['ID пользователя', user.id],
          ]} />
        </Panel>
      )}
    </>
  )
}
