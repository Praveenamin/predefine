pipeline {
  agent any
  environment {
    DOCKERHUB_CREDENTIALS = credentials('dockerhub-credentials')
    BACKEND_IMAGE = 'praveenamin/predefine-backend'
    FRONTEND_IMAGE = 'praveenamin/predefine-frontend'
  }
  stages {
    stage('Checkout') {
      steps {
        checkout scm
      }
    }
    stage('Install Dependencies') {
      parallel {
        backend: {
          dir('backend') {
            sh 'npm install'
          }
        }
        frontend: {
          dir('frontend') {
            sh 'npm install'
          }
        }
      }
    }
    stage('Build Frontend') {
      steps {
        dir('frontend') {
          sh 'npm run build'
        }
      }
    }
    stage('Build Docker Images') {
      steps {
        sh 'docker build -t ${BACKEND_IMAGE}:latest backend'
        sh 'docker build -t ${FRONTEND_IMAGE}:latest frontend'
      }
    }
    stage('Push Docker Images') {
      steps {
        withCredentials([usernamePassword(credentialsId: env.DOCKERHUB_CREDENTIALS, usernameVariable: 'DOCKER_USER', passwordVariable: 'DOCKER_PASS')]) {
          sh 'echo "$DOCKER_PASS" | docker login -u "$DOCKER_USER" --password-stdin'
          sh 'docker push ${BACKEND_IMAGE}:latest'
          sh 'docker push ${FRONTEND_IMAGE}:latest'
        }
      }
    }
  }
  post {
    always {
      cleanWs()
    }
  }
}
