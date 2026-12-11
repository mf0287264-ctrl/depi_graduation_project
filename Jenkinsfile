pipeline {
    agent any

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

                        docker tag hexa-frontend:v1 mohamedfarid22/depi:frontend
                        docker tag hexa-user:v1 mohamedfarid22/depi:user-service
                        docker tag hexa-catalog:v1 mohamedfarid22/depi:catalog-service
                        docker tag hexa-search:v1 mohamedfarid22/depi:search-service
                        docker tag hexa-payment:v1 mohamedfarid22/depi:payment-service

                        docker push mohamedfarid22/depi:frontend
                        docker push mohamedfarid22/depi:user-service
                        docker push mohamedfarid22/depi:catalog-service
                        docker push mohamedfarid22/depi:search-service
                        docker push mohamedfarid22/depi:payment-service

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
                        curl -f http://"$AWS_IP"/api/user-service/health
                        curl -f http://"$AWS_IP"/api/catalog-service/health
                        curl -f http://"$AWS_IP"/api/search-service/health
                        curl -f http://"$AWS_IP"/api/payment-service/health
                    '''
                }
            }
        }
    }
}