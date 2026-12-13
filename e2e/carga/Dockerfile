# JMeter oficial de Apache, con su suma de comprobación. Lo usa e2e/carga/correr.sh.
FROM eclipse-temurin:21-jre-alpine
ADD --checksum=sha256:f68efc17fe060f698c48a6abe2599a933927486bda2924dbe14c74895318ddde https://archive.apache.org/dist/jmeter/binaries/apache-jmeter-5.6.3.tgz /tmp/jmeter.tgz
RUN tar -xzf /tmp/jmeter.tgz -C /opt && rm /tmp/jmeter.tgz
ENTRYPOINT ["/opt/apache-jmeter-5.6.3/bin/jmeter"]
