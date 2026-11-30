# Task Manager

Aplicación Kanban desplegable en Kubernetes con dos componentes contenerizados:

- **Frontend**: React servido por Nginx; `/api` se enruta al servicio interno de backend.
- **Backend**: API REST en Express, con dos réplicas y comprobaciones de salud.

MongoDB es un servicio administrado de Azure y queda fuera del manifiesto y del
ciclo de contenerización. El backend se conecta a él mediante `MONGO_URI`. El
servicio `kanban-front` publica la interfaz mediante un `LoadBalancer`; la API
solo se expone dentro del clúster.

## Construir y publicar las imágenes

Desde la raíz del repositorio, construye y publica las imágenes en el registro
referenciado por `k8s-kanban.yaml` (cambia el nombre del registro si es necesario):

```powershell
docker build -t jlaython/task-manager-backend:2.0 .\backend
docker build -t jlaython/task-manager-frontend:2.0 .\frontend
docker push jlaython/task-manager-backend:2.0
docker push jlaython/task-manager-frontend:2.0
```

## Desplegar en Kubernetes

Obtén la cadena de conexión del servicio MongoDB administrado de Azure y crea el
secreto en el clúster. No guardes la cadena ni sus credenciales en el repositorio:

```powershell
kubectl create namespace unir-apps
kubectl create secret generic kanban-secrets -n unir-apps `
  --from-literal=MONGO_URI='<cadena-de-conexion-de-Azure>'
kubectl apply -f .\k8s-kanban.yaml
```

Si el namespace ya existe, omite el primer comando. Usa la cadena de conexión
proporcionada por Azure, incluidos los parámetros TLS requeridos por el servicio.
Configura también la conectividad de red entre el clúster y la base de datos
(reglas de firewall o acceso privado y resolución DNS, según la configuración de Azure).
Para producción, se recomienda sincronizar el secreto desde Azure Key Vault en
lugar de mantenerlo manualmente en Kubernetes.

Comprueba el estado del despliegue y obtén la dirección de la interfaz:

```powershell
kubectl get pods,services -n unir-apps
kubectl get service kanban-front -n unir-apps
```

En clústeres locales, configura el acceso `LoadBalancer` según la plataforma
(por ejemplo, `minikube tunnel` en Minikube).

## Desarrollo local

Configura las variables de backend a partir de `.env.example`. MongoDB debe estar
disponible en la dirección indicada por `MONGO_URI`. El backend expone los
endpoints `/health/startup`, `/health/live` y `/health/ready`, y reintenta la
conexión si la base de datos todavía no está disponible.
