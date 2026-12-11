pipeline {
    agent any

    environment {
        DOCKER_REPO = 'mohamedfarid22/depi'
    }

    stages {
        stage('Build') {
            steps {
                sh 'docker compose build'
            }
        }

        stage('Push') {
            steps {
                withCredentials([usernamePassword(credentialsId: 'dockerhub-creds', usernameVariable: 'DOCKER_USER', passwordVariable: 'DOCKER_PASS')]) {
                    sh '''
                        echo "$DOCKER_PASS" | docker login -u "$DOCKER_USER" --password-stdin
                        docker tag hexa-frontend:v1 ${DOCKER_REPO}:frontend
                        docker tag hexa-user:v1 ${DOCKER_REPO}:user-service
                        docker tag hexa-catalog:v1 ${DOCKER_REPO}:catalog-service
                        docker tag hexa-search:v1 ${DOCKER_REPO}:search-service
                        docker tag hexa-payment:v1 ${DOCKER_REPO}:payment-service

                        docker push ${DOCKER_REPO}:frontend
                        docker push ${DOCKER_REPO}:user-service
                        docker push ${DOCKER_REPO}:catalog-service
                        docker push ${DOCKER_REPO}:search-service
                        docker push ${DOCKER_REPO}:payment-service
                        docker logout
                    '''
                }
            }
        }

        stage('Deploy') {
            steps {
                withCredentials([
                    file(credentialsId: 'aws-ec2-key', variable: 'EC2_KEY'),
                    string(credentialsId: 'aws-ec2-ip', variable: 'AWS_IP')
                ]) {
                    sh '''
                        chmod 400 "$EC2_KEY"
                        ssh -i "$EC2_KEY" -o StrictHostKeyChecking=no ubuntu@"$AWS_IP" '
                            cd ~/depi-k8s
                            git fetch origin
                            git checkout dev
                            git pull origin dev

                            sudo kubectl apply -R -f k8s/
                            sudo kubectl create configmap nginx-config --from-file=default.conf=nginx/nginx.conf -n hexaxotics --dry-run=client -o yaml | sudo kubectl apply -f -

                            for tag in frontend user-service catalog-service search-service payment-service; do
                                sudo k3s crictl pull mohamedfarid22/depi:$tag
                            done

                            sudo kubectl rollout restart deployment -n hexaxotics
                            sudo kubectl rollout status deployment -n hexaxotics --timeout=120s
                        '
                    '''
                }
            }
        }

        stage('Test') {
            steps {
                withCredentials([string(credentialsId: 'aws-ec2-ip', variable: 'AWS_IP')]) {
                    sh '''
                        sleep 5
                        curl -f http://$AWS_IP:30080/api/user-service/health
                    '''
                }
            }
        }
    }
}
