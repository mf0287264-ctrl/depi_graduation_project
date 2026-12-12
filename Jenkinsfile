pipeline {
    agent any

    parameters {
        booleanParam(name: 'DEPLOY_TO_EC2', defaultValue: false, description: 'Deploy this build to EC2 after approval')
    }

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
            when { expression { params.DEPLOY_TO_EC2 } }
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
            when { expression { params.DEPLOY_TO_EC2 } }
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
                            git pull --ff-only origin dev

                            sudo kubectl apply -f k8s/01-namespace.yaml
                            sudo kubectl get secret hexa-supabase -n hexaxotics >/dev/null
                            sudo kubectl create configmap nginx-config --from-file=default.conf=nginx/nginx.conf -n hexaxotics --dry-run=client -o yaml | sudo kubectl apply -f -

                            if ! sudo kubectl get secret nginx-tls -n hexaxotics >/dev/null 2>&1; then
                                openssl req -x509 -nodes -days 365 -newkey rsa:2048 -keyout /tmp/nginx-tls.key -out /tmp/nginx-tls.crt -subj "/CN=localhost"
                                sudo kubectl create secret tls nginx-tls --cert=/tmp/nginx-tls.crt --key=/tmp/nginx-tls.key -n hexaxotics
                                rm -f /tmp/nginx-tls.crt /tmp/nginx-tls.key
                            fi

                            sudo kubectl apply -R -f k8s/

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
            when { expression { params.DEPLOY_TO_EC2 } }
            steps {
                withCredentials([string(credentialsId: 'aws-ec2-ip', variable: 'AWS_IP')]) {
                    sh '''
                        sleep 5
                        curl -fk https://$AWS_IP/api/user-service/health
                    '''
                }
            }
        }
    }
}
